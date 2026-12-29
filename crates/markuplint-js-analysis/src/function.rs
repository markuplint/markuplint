use std::{
    cell::{Cell, RefCell},
    hash::Hash,
    rc::Rc,
};

use oxc_ast::ast::BinaryOperator;
use oxc_react_compiler::react_compiler_hir::{
    BlockId, IdentifierId, InstructionValue, JsxAttribute, JsxTag, PrimitiveValue,
};
use oxc_semantic::NodeId;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::{
    analysis::File,
    calls::Called,
    changes::{Changes, Role},
    objects::{Fate, Read},
    origin::{Attribute, Element, Item, Literal, Number, Origin, Tag, Value},
    unit::{Definition, Guard, Kind, Site, Test, Unit, Written},
};

/// How much to look at for one answer. What is not decided by then is [`Origin::Unknown`]. A large function of an
/// application takes some thousands.
const MAX_STEPS: usize = 200_000;

/// What was found for each question. Nothing is there for one that is being answered.
type Found<K, V> = RefCell<FxHashMap<K, Option<V>>>;

/// A function in SSA form, and those of the same file that it calls.
pub struct Function<'a> {
    pub(crate) file: &'a dyn File<'a>,
    /// The function, and the others that were needed so far.
    pub(crate) units: RefCell<Vec<Rc<Unit<'a>>>>,
    /// The index of each of them. One that has no result has none.
    pub(crate) unit_of: RefCell<FxHashMap<NodeId, Option<usize>>>,
    pub(crate) frames: Interner<Frame>,
    nodes: Interner<Node<'a>>,
    /// What [`Self::resolve`] found.
    resolved: Found<Value, Rc<[Value]>>,
    reached: RefCell<FxHashMap<(FrameId, usize), bool>>,
    pub(crate) called: RefCell<FxHashMap<Value, Called>>,
    pub(crate) changes: RefCell<FxHashMap<(usize, IdentifierId, Role), Rc<Changes>>>,
    pub(crate) fates: Found<(FrameId, IdentifierId, Role, bool), Rc<Fate>>,
    pub(crate) parts: Found<Value, Rc<[Attribute<'a>]>>,
    pub(crate) read: Found<(Value, &'a str), Read>,
    pub(crate) lists: Found<Value, Option<Rc<[Item]>>>,
    /// Whether the first parameter is an object in any case ([`Self::given_an_object`]).
    is_given_an_object: bool,
    steps: Cell<usize>,
    /// How many values are being resolved, each for the one before it.
    depth: Cell<usize>,
}

/// One call of a function, or all those that nothing is known of.
#[derive(Clone, PartialEq, Eq, Hash)]
pub struct Frame {
    pub unit: usize,
    /// The function, by its index in the unit.
    pub body: usize,
    /// The call of the function around it that made it. There is one for each function in another one.
    pub around: Option<FrameId>,
    pub arguments: Arguments,
    /// The result of the call, when it is one that is followed.
    pub call: Option<Value>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct FrameId(u32);

impl FrameId {
    /// The function that is analysed.
    pub const OWN: Self = Self(0);
}

#[derive(Clone, PartialEq, Eq, Hash)]
pub enum Arguments {
    /// Those of the function that is analysed.
    Own,
    Unknown,
    /// Not known, but for what they are made of ([`Function::ingredients`]).
    MadeOf(Value),
    Given(Rc<[Item]>),
}

/// What a [`Value`] stands for.
#[derive(Clone, PartialEq, Eq, Hash)]
pub enum Node<'a> {
    Unknown,
    /// See [`Origin::Falsy`].
    Falsy,
    Literal(Literal<'a>),
    /// A value of the graph. The frame is one of the function that has it.
    Place(FrameId, IdentifierId),
    /// What a call of the frame returns.
    Returned(FrameId),
    Object(Rc<[Attribute<'a>]>),
    /// A list that a method makes, with the result of the call.
    List {
        call: Value,
        items: Rc<[Item]>,
    },
    /// See [`Origin::Property`] and [`Origin::Rest`].
    Property {
        object: Value,
        name: &'a str,
    },
    Rest {
        object: Value,
        taken: Rc<[&'a str]>,
    },
    /// See [`Kind::Item`].
    Item {
        list: Value,
        index: Option<usize>,
    },
    /// See [`Function::flat`].
    Flat {
        value: Value,
        is_deep: bool,
    },
    /// Something in this value of which nothing else is known.
    Within(Value),
    OneOf(Rc<[Value]>),
}

/// Gives each value a number.
pub struct Interner<T> {
    known: RefCell<(Vec<T>, FxHashMap<T, u32>)>,
}

impl<T: Clone + Eq + Hash> Interner<T> {
    fn new() -> Self {
        Self {
            known: RefCell::new((vec![], FxHashMap::default())),
        }
    }

    fn add(&self, value: T) -> u32 {
        let (values, numbers) = &mut *self.known.borrow_mut();
        *numbers.entry(value).or_insert_with_key(|value| {
            values.push(value.clone());
            u32::try_from(values.len() - 1).expect("the steps are limited")
        })
    }

    fn get(&self, number: u32) -> T {
        self.known.borrow().0[number as usize].clone()
    }

    fn len(&self) -> usize {
        self.known.borrow().0.len()
    }
}

/// The value of [`Node::Unknown`].
pub const UNKNOWN: Value = Value(0);

impl<'a> Function<'a> {
    pub(crate) fn new(file: &'a dyn File<'a>, node: NodeId, unit: Unit<'a>) -> Self {
        let function = Self {
            file,
            units: RefCell::new(vec![Rc::new(unit)]),
            unit_of: RefCell::new(FxHashMap::from_iter([(node, Some(0))])),
            frames: Interner::new(),
            nodes: Interner::new(),
            resolved: RefCell::default(),
            reached: RefCell::default(),
            called: RefCell::default(),
            changes: RefCell::default(),
            fates: RefCell::default(),
            parts: RefCell::default(),
            read: RefCell::default(),
            lists: RefCell::default(),
            is_given_an_object: false,
            steps: Cell::new(0),
            depth: Cell::new(0),
        };
        function.nodes.add(Node::Unknown);
        function.frames.add(Frame {
            unit: 0,
            body: 0,
            around: None,
            arguments: Arguments::Own,
            call: None,
        });
        function
    }

    /// Takes the function for one that is always called with an object first, as React calls a component. The default value of
    /// that parameter is then never what it is.
    #[must_use]
    pub fn given_an_object(mut self) -> Self {
        self.is_given_an_object = true;
        self
    }

    /// What a call of the function can give: the origins of the value of each `return`, and `undefined` when its end is
    /// reached. For an `async` function, that is what its promise resolves to. There is none when the function always throws.
    pub fn returned(&self) -> Vec<Origin<'a>> {
        self.origins(self.result())
    }

    /// The value that has the origins of [`Self::returned`].
    pub fn result(&self) -> Value {
        if self.unit(0).bodies[0].hir.generator {
            // An iterator, and not what it returns
            return UNKNOWN;
        }
        self.value(Node::Returned(FrameId::OWN))
    }

    /// The elements and the fragments that the function makes, and those in it, whatever becomes of them. Of what a function
    /// in it is called with, nothing is known here: the origins of the value of a call have that.
    pub fn elements(&self) -> Vec<Origin<'a>> {
        self.restart();
        let unit = self.unit(0);
        let mut elements = vec![];
        for body in 0..unit.bodies.len() {
            for (_, index) in unit.instructions_of(body) {
                if let InstructionValue::JsxExpression { .. } | InstructionValue::JsxFragment { .. } =
                    unit.instruction(body, index)
                {
                    let result = unit.bodies[body].hir.instructions[index].lvalue.identifier;
                    elements.push(self.origin(self.place(FrameId::OWN, result)));
                }
            }
        }
        elements
    }

    /// What can make `value`, in the order of the source as far as the graph keeps it, each origin once. There is none for a
    /// value that is never there, as what is before it always throws.
    ///
    /// In a loop, an element can have itself in it (`x = <a>{x}</a>`): what follows the parts has to stop at a value that it
    /// is following already.
    pub fn origins(&self, value: Value) -> Vec<Origin<'a>> {
        self.restart();
        let mut seen = FxHashSet::default();
        self.resolve(value)
            .iter()
            .map(|source| self.origin(*source))
            .filter(|origin| seen.insert(origin.clone()))
            .collect()
    }

    /// Gives the steps of a new question.
    pub(crate) fn restart(&self) {
        self.steps.set(MAX_STEPS);
    }

    pub(crate) fn unit(&self, index: usize) -> Rc<Unit<'a>> {
        self.units.borrow()[index].clone()
    }

    /// The index of a function that is not in this one, when it has a result.
    pub(crate) fn unit_of(&self, node: NodeId) -> Option<usize> {
        if let Some(index) = self.unit_of.borrow().get(&node) {
            return *index;
        }
        let index = self.file.callee(node).map(|unit| {
            let mut units = self.units.borrow_mut();
            units.push(unit);
            units.len() - 1
        });
        self.unit_of.borrow_mut().insert(node, index);
        index
    }

    pub(crate) fn frame(&self, id: FrameId) -> Frame {
        self.frames.get(id.0)
    }

    pub(crate) fn enter(&self, frame: Frame) -> FrameId {
        FrameId(self.frames.add(frame))
    }

    pub(crate) fn number_of_frames(&self) -> usize {
        self.frames.len()
    }

    pub(crate) fn node(&self, value: Value) -> Node<'a> {
        self.nodes.get(value.0)
    }

    pub(crate) fn value(&self, node: Node<'a>) -> Value {
        Value(self.nodes.add(node))
    }

    pub(crate) fn literal(&self, literal: Literal<'a>) -> Value {
        self.value(Node::Literal(literal))
    }

    /// One of several values.
    pub(crate) fn one_of(&self, mut values: Vec<Value>) -> Value {
        if values.len() == 1 {
            values.swap_remove(0)
        } else {
            self.value(Node::OneOf(values.into()))
        }
    }

    /// Counts what is looked at. Whether to go on.
    pub(crate) fn step(&self) -> bool {
        let left = self.steps.get();
        self.steps.set(left.saturating_sub(1));
        left > 0
    }

    pub(crate) fn has_steps(&self) -> bool {
        self.steps.get() > 0
    }

    /// The value that a function has under `id`, in one of its calls. It can be one of a function around that, whose call is
    /// then the one that made it, or one of a function inside, of which nothing is known then but that it is called.
    pub(crate) fn place(&self, frame: FrameId, id: IdentifierId) -> Value {
        let Frame { unit: index, .. } = self.frame(frame);
        let unit = self.unit(index);
        let Some(Definition { body, .. }) = unit.definition(id) else {
            return UNKNOWN;
        };
        let mut nearest = frame;
        loop {
            let Frame { body: at, around, .. } = self.frame(nearest);
            if unit.is_in(*body, at) {
                break;
            }
            nearest = around.expect("the outermost function is around each other one");
        }
        let at = self.frame(nearest).body;
        let mut inside: Vec<_> = unit.around(*body).take_while(|&body| body != at).collect();
        while let Some(body) = inside.pop() {
            nearest = self.enter(Frame {
                unit: index,
                body,
                around: Some(nearest),
                arguments: Arguments::Unknown,
                call: None,
            });
        }
        self.value(Node::Place(nearest, id))
    }

    /// The definition of a place, with its frame.
    pub(crate) fn defined<R>(
        &self,
        value: Value,
        then: impl FnOnce(FrameId, &Unit<'a>, IdentifierId, &Definition<'a>) -> R,
    ) -> Option<R> {
        let Node::Place(frame, id) = self.node(value) else {
            return None;
        };
        let unit = self.unit(self.frame(frame).unit);
        unit.definition(id).map(|definition| then(frame, &unit, id, definition))
    }

    /// The instruction that a place is the result of.
    pub(crate) fn instruction<R>(
        &self,
        value: Value,
        then: impl FnOnce(FrameId, Site, &InstructionValue<'a>) -> R,
    ) -> Option<R> {
        self.defined(value, |frame, unit, _, definition| match definition.kind {
            Kind::Instruction(index) => Some(then(frame, definition.site, unit.instruction(definition.body, index))),
            _ => None,
        })?
    }

    /// Whether [`Self::resolve`] is looking for the sources of a value. That is so when the value is made of itself, in a
    /// loop.
    pub(crate) fn is_resolving(&self, value: Value) -> bool {
        matches!(self.resolved.borrow().get(&value), Some(None))
    }

    /// Follows a value back through copies, joined branches and calls, to what makes it. What it finds is a value too: one
    /// that is its own source. Each is visited once, so the work is bounded by the size of the functions, whatever the number
    /// of paths.
    pub(crate) fn resolve(&self, value: Value) -> Rc<[Value]> {
        match self.resolved.borrow().get(&value) {
            Some(Some(sources)) => return sources.clone(),
            Some(None) => return Rc::new([UNKNOWN]),
            None => {}
        }
        // In a loop, an object can be made of itself without an end: `a = { ...a, b: a.c }`
        if self.depth.get() >= self.file.max_depth() {
            self.steps.set(0);
            return Rc::new([UNKNOWN]);
        }
        self.depth.update(|depth| depth + 1);
        let sources = self.sources(value);
        self.depth.update(|depth| depth - 1);
        sources
    }

    fn sources(&self, value: Value) -> Rc<[Value]> {
        self.resolved.borrow_mut().insert(value, None);
        let mut sources = vec![];
        let mut found = FxHashSet::default();
        let mut seen = FxHashSet::default();
        let mut pending = vec![value];
        while let Some(next) = pending.pop() {
            if !seen.insert(next) {
                continue;
            }
            if !self.step() {
                break;
            }
            if let Some(Some(known)) = self.resolved.borrow().get(&next) {
                sources.extend(known.iter().filter(|source| found.insert(**source)));
                continue;
            }
            match self.expand(next) {
                Some(values) => pending.extend(values.iter().rev()),
                None => {
                    if found.insert(next) {
                        sources.push(next);
                    }
                }
            }
        }
        if !self.has_steps() {
            // Another question may have the steps for it
            self.resolved.borrow_mut().remove(&value);
            return Rc::new([UNKNOWN]);
        }
        let sources: Rc<[Value]> = sources.into();
        self.resolved.borrow_mut().insert(value, Some(sources.clone()));
        sources
    }

    /// The values that a value is one of. Nothing for a source.
    fn expand(&self, value: Value) -> Option<Vec<Value>> {
        match self.node(value) {
            Node::Place(..) => {
                let expanded = self.defined(value, |frame, unit, id, definition| {
                    let values = self.expand_place(value, frame, unit, definition)?;
                    // Of what is written to, only what the code makes is followed
                    Some(if unit.written.objects.contains(&id) {
                        self.others_as_unknown(values)
                    } else {
                        values
                    })
                });
                expanded.unwrap_or_else(|| Some(vec![UNKNOWN]))
            }
            Node::Returned(frame) => Some(self.returned_by(frame)),
            Node::Item { list, index } => Some(self.item(list, index)),
            Node::Flat { value, is_deep } => Some(self.flat(value, is_deep)),
            Node::OneOf(values) => Some(values.to_vec()),
            Node::Rest { object, taken } => self.rest(object, &taken),
            Node::Within(_) => Some(vec![UNKNOWN]),
            Node::Unknown
            | Node::Falsy
            | Node::Literal(_)
            | Node::Object(_)
            | Node::List { .. }
            | Node::Property { .. } => None,
        }
    }

    /// The sources of some values, with [`UNKNOWN`] for those that the code does not make.
    fn others_as_unknown(&self, values: Vec<Value>) -> Vec<Value> {
        let value = self.one_of(values);
        if self.is_resolving(value) {
            return vec![UNKNOWN];
        }
        let sources = self.resolve(value);
        let known =
            |source: Value| self.is_object(source) || matches!(self.node(source), Node::Literal(_) | Node::Falsy);
        sources
            .iter()
            .map(|source| if known(*source) { *source } else { UNKNOWN })
            .collect()
    }

    fn expand_place(
        &self,
        value: Value,
        frame: FrameId,
        unit: &Unit<'a>,
        definition: &Definition<'a>,
    ) -> Option<Vec<Value>> {
        let place = |id| self.place(frame, id);
        let boolean = |can_be_true: bool, can_be_false: bool| {
            let mut values = vec![];
            values.extend(can_be_true.then(|| self.literal(Literal::Boolean(true))));
            values.extend(can_be_false.then(|| self.literal(Literal::Boolean(false))));
            Some(values)
        };
        match &definition.kind {
            Kind::Copy(id) => Some(vec![place(*id)]),
            Kind::Assigned(id) => {
                let assigned = place(*id);
                let Some(test) = unit.kept(definition, *id).filter(|_| !self.is_resolving(assigned)) else {
                    return Some(vec![assigned]);
                };
                let sources = self.resolve(assigned);
                let sources = sources.iter().filter(|source| self.can_be(**source, test));
                Some(sources.flat_map(|source| self.kept(*source, test)).collect())
            }
            Kind::Phi(operands) => {
                let operands = operands
                    .iter()
                    .filter(|(pred, _)| self.is_reached(frame, unit, definition.body, *pred));
                Some(operands.map(|(_, id)| place(*id)).collect())
            }
            Kind::Variable(ids) => Some(ids.iter().map(|id| place(*id)).collect()),
            Kind::Param(index) => match self.frame(frame).arguments {
                Arguments::Own => None,
                Arguments::Unknown | Arguments::MadeOf(_) => Some(vec![UNKNOWN]),
                Arguments::Given(items) => Some(vec![self.argument(&items, *index)]),
            },
            Kind::RestOfParams(_) => match self.frame(frame).arguments {
                Arguments::Given(_) => None,
                Arguments::Own | Arguments::Unknown | Arguments::MadeOf(_) => Some(vec![UNKNOWN]),
            },
            Kind::Property { object, name } => self.property(value, place(*object), name),
            Kind::Computed { object, key } => Some(self.computed_property(value, place(*object), place(*key))),
            Kind::Item { list, index } => {
                let list = place(*list);
                Some(if self.is_resolving(list) {
                    vec![UNKNOWN]
                } else {
                    self.item(list, *index)
                })
            }
            Kind::Undefined => Some(vec![self.literal(Literal::Undefined)]),
            Kind::Boolean => boolean(true, true),
            Kind::Not(id) => boolean(
                self.any_can_be(place(*id), Test::Falsy),
                self.any_can_be(place(*id), Test::Truthy),
            ),
            Kind::Equal {
                left,
                right,
                is_negated,
            } => {
                let (can_be, can_differ) = self.compare(place(*left), place(*right));
                if *is_negated {
                    boolean(can_differ, can_be)
                } else {
                    boolean(can_be, can_differ)
                }
            }
            Kind::This | Kind::Outside(_) | Kind::Rest { .. } => None,
            Kind::Super | Kind::RestOfList(_) => Some(vec![UNKNOWN]),
            Kind::Instruction(index) => match unit.instruction(definition.body, *index) {
                InstructionValue::Primitive { value, .. } => match value {
                    PrimitiveValue::String(text) => Some(vec![
                        text.as_str()
                            .map_or(UNKNOWN, |text| self.literal(Literal::String(text))),
                    ]),
                    PrimitiveValue::Boolean(value) => Some(vec![self.literal(Literal::Boolean(*value))]),
                    PrimitiveValue::Null => Some(vec![self.literal(Literal::Null)]),
                    PrimitiveValue::Undefined => Some(vec![self.literal(Literal::Undefined)]),
                    PrimitiveValue::Number(number) => {
                        Some(vec![self.literal(Literal::Number(Number::new(number.value())))])
                    }
                    PrimitiveValue::BigInt { .. } => None,
                },
                InstructionValue::JSXText { value, .. } => Some(vec![
                    value
                        .as_str()
                        .map_or(UNKNOWN, |text| self.literal(Literal::String(text))),
                ]),
                InstructionValue::CallExpression { callee, args, .. } => {
                    self.call(value, frame, unit, None, callee.identifier, args)
                }
                InstructionValue::MethodCall {
                    receiver,
                    property,
                    args,
                    ..
                } => self.call(value, frame, unit, Some(receiver.identifier), property.identifier, args),
                _ => None,
            },
        }
    }

    /// Whether one of the sources of a value can be such a one.
    pub(crate) fn any_can_be(&self, value: Value, test: Test) -> bool {
        self.is_resolving(value) || self.resolve(value).iter().any(|source| self.can_be(*source, test))
    }

    /// What is left of a source that can be such a one.
    fn kept(&self, source: Value, test: Test) -> Vec<Value> {
        match (self.node(source), test) {
            (Node::Literal(_), _) | (_, Test::Truthy | Test::Present | Test::Defined) => vec![source],
            (_, Test::Falsy) => vec![self.value(Node::Falsy)],
            (_, Test::Nullish) => [Literal::Null, Literal::Undefined]
                .map(|literal| self.literal(literal))
                .into(),
        }
    }

    fn can_be(&self, source: Value, test: Test) -> bool {
        let is_truthy = match self.node(source) {
            Node::Falsy => return test != Test::Truthy,
            Node::Literal(literal) => match literal {
                Literal::String(string) => !string.is_empty(),
                Literal::Boolean(value) => value,
                Literal::Number(number) => number.value() != 0.0 && !number.value().is_nan(),
                Literal::Null => return matches!(test, Test::Falsy | Test::Nullish | Test::Defined),
                Literal::Undefined => return matches!(test, Test::Falsy | Test::Nullish),
            },
            _ if self.is_known_object(source) => true,
            _ => return true,
        };
        match test {
            Test::Truthy => is_truthy,
            Test::Falsy => !is_truthy,
            Test::Nullish => false,
            Test::Present | Test::Defined => true,
        }
    }

    /// Whether two values can be equal (`===`), and whether they can differ.
    fn compare(&self, left: Value, right: Value) -> (bool, bool) {
        if self.is_resolving(left) || self.is_resolving(right) {
            return (true, true);
        }
        let (left, right) = (self.resolve(left), self.resolve(right));
        let (mut can_be, mut can_differ) = (false, false);
        for a in &*left {
            for b in &*right {
                if !self.step() || can_be && can_differ {
                    return (true, true);
                }
                match (self.node(*a), self.node(*b)) {
                    (Node::Literal(a), Node::Literal(b)) => {
                        let is_equal = match (a, b) {
                            (Literal::Number(a), Literal::Number(b)) => a.is_equal(b),
                            _ => a == b,
                        };
                        can_be |= is_equal;
                        can_differ |= !is_equal;
                    }
                    (Node::Literal(_), _) if self.is_known_object(*b) => can_differ = true,
                    (_, Node::Literal(_)) if self.is_known_object(*a) => can_differ = true,
                    _ => return (true, true),
                }
            }
        }
        (can_be, can_differ)
    }

    /// Whether a function writes to something, or one that it is called from.
    pub(crate) fn is_written(&self, frame: FrameId, is_it: impl Fn(&Written<'a>) -> bool) -> bool {
        self.callers(frame)
            .any(|frame| is_it(&self.unit(self.frame(frame).unit).written))
    }

    /// Whether a source is an object that the code makes, whatever is known of what is in it.
    pub(crate) fn is_object(&self, source: Value) -> bool {
        self.is_made(source)
            || self
                .instruction(source, |_, _, instruction| {
                    matches!(
                        instruction,
                        InstructionValue::JsxExpression { .. }
                            | InstructionValue::JsxFragment { .. }
                            | InstructionValue::FunctionExpression { .. }
                            | InstructionValue::ObjectMethod { .. }
                    )
                })
                .unwrap_or(false)
    }

    /// Whether a source is an object, one that the function is given included.
    fn is_known_object(&self, source: Value) -> bool {
        self.is_object(source)
            || self.is_given_an_object
                && self
                    .defined(source, |frame, _, _, definition| {
                        frame == FrameId::OWN && matches!(definition.kind, Kind::Param(0))
                    })
                    .unwrap_or(false)
    }

    /// Whether a block can run in a call.
    pub(crate) fn is_reached(&self, frame: FrameId, unit: &Unit<'a>, body: usize, block: BlockId) -> bool {
        let Some(flow) = unit.flow(body) else {
            return true;
        };
        let mut block = Some(flow.graph.index(block));
        // From the block up to the entry, which everything goes through
        let mut path = vec![];
        let mut is_reached = true;
        while let Some(index) = block {
            // What is being decided counts as reached until then
            if let Some(known) = self.reached.borrow().get(&(frame, index)) {
                is_reached = *known;
                break;
            }
            path.push(index);
            block = flow.graph.dominator(index);
        }
        while let Some(index) = path.pop() {
            self.reached.borrow_mut().insert((frame, index), true);
            if is_reached && let Some(Guard { tested, test }) = flow.guard(index) {
                is_reached = self.any_can_be(self.place(frame, tested), test) || !self.has_steps();
            }
            self.reached.borrow_mut().insert((frame, index), is_reached);
        }
        is_reached
    }

    fn origin_of_object(&self, source: Value) -> Origin<'a> {
        let parts = self.parts(source);
        // `...rest` alone is said to be that
        if let [Attribute::Spread(value)] = *parts
            && let Node::Rest { object, taken } = self.node(value)
            && *self.resolve(value) == [value]
        {
            let taken = taken.to_vec();
            return Origin::Rest { object, taken };
        }
        Origin::Object(parts.to_vec())
    }

    /// What makes a value that is its own source.
    pub(crate) fn origin(&self, source: Value) -> Origin<'a> {
        if self.is_list(source) {
            return self
                .items(source)
                .map_or(Origin::Unknown, |items| Origin::List(items.to_vec()));
        }
        match self.node(source) {
            Node::Literal(literal) => Origin::Literal(literal),
            Node::Property { object, name } => Origin::Property { object, name },
            Node::Rest { object, taken } => Origin::Rest {
                object,
                taken: taken.to_vec(),
            },
            Node::Place(..) => self
                .defined(source, |frame, unit, id, definition| {
                    self.origin_of_place(source, frame, unit, id, definition)
                })
                .unwrap_or(Origin::Unknown),
            Node::Object(_) => self.origin_of_object(source),
            Node::Falsy => Origin::Falsy,
            Node::Unknown
            | Node::List { .. }
            | Node::Returned(_)
            | Node::Item { .. }
            | Node::Within(_)
            | Node::Flat { .. }
            | Node::OneOf(_) => Origin::Unknown,
        }
    }

    /// Whether a value is a string in any case.
    fn is_text(&self, value: Value, known: &mut FxHashMap<Value, bool>) -> bool {
        let sources = self.resolve(value);
        !sources.is_empty()
            && sources.iter().all(|source| {
                if matches!(self.node(*source), Node::Literal(Literal::String(_))) {
                    return true;
                }
                if let Some(is_text) = known.get(source) {
                    return *is_text;
                }
                // In a loop, a string can be made of itself: `a = a + 'b'`
                known.insert(*source, true);
                let sides = self.instruction(*source, |frame, _, instruction| match instruction {
                    InstructionValue::TemplateLiteral { .. } => Some(vec![]),
                    InstructionValue::BinaryExpression {
                        operator: BinaryOperator::Addition,
                        left,
                        right,
                        ..
                    } => Some([left, right].map(|side| self.place(frame, side.identifier)).into()),
                    _ => None,
                });
                let is_text = match sides.flatten().as_deref() {
                    None => false,
                    Some([]) => true,
                    Some(sides) => sides.iter().any(|side| self.is_text(*side, known)),
                };
                known.insert(*source, is_text);
                is_text
            })
    }

    fn origin_of_place(
        &self,
        source: Value,
        frame: FrameId,
        unit: &Unit<'a>,
        id: IdentifierId,
        definition: &Definition<'a>,
    ) -> Origin<'a> {
        let place = |id| self.place(frame, id);
        if unit.written.objects.contains(&id) {
            return Origin::Unknown;
        }
        match &definition.kind {
            Kind::Param(index) => Origin::Param(*index),
            Kind::Property { object, name } => Origin::Property {
                object: place(*object),
                name,
            },
            Kind::Rest { .. } => self.origin_of_object(source),
            // The `this` of another function is not that of this one
            Kind::This if self.frame(frame).unit == 0 && !unit.written.this => Origin::This,
            Kind::Outside(outside) if !self.is_written(frame, |written| written.outside.contains(outside)) => {
                Origin::Outside(*outside)
            }
            Kind::Instruction(index) => {
                let instruction = unit.instruction(definition.body, *index);
                let span = unit.bodies[definition.body].hir.instructions[*index].span;
                match instruction {
                    InstructionValue::ObjectExpression { .. } => self.origin_of_object(source),
                    InstructionValue::FunctionExpression { .. } | InstructionValue::ObjectMethod { .. } => {
                        span.map_or(Origin::Unknown, Origin::Function)
                    }
                    InstructionValue::JsxFragment { children, .. } => Origin::Fragment {
                        children: children.iter().map(|child| place(child.identifier)).collect(),
                        span,
                    },
                    InstructionValue::JsxExpression {
                        tag, props, children, ..
                    } => Origin::Element(Element {
                        tag: match tag {
                            JsxTag::Builtin(tag) => Tag::Name(tag.name.as_str()),
                            JsxTag::Place(tag) => Tag::Value(place(tag.identifier)),
                        },
                        attributes: props
                            .iter()
                            .map(|prop| match prop {
                                JsxAttribute::Attribute { name, place: value, .. } => Attribute::Named {
                                    name: name.as_str(),
                                    value: place(value.identifier),
                                },
                                JsxAttribute::SpreadAttribute { argument, .. } => {
                                    Attribute::Spread(place(argument.identifier))
                                }
                            })
                            .collect(),
                        children: children.iter().flatten().map(|child| place(child.identifier)).collect(),
                        span,
                    }),
                    InstructionValue::TemplateLiteral { quasis, subexprs, .. } => {
                        let mut values = vec![];
                        for (index, quasi) in quasis.iter().enumerate() {
                            let text = quasi.cooked.as_ref().map(|text| text.as_str());
                            values.push(
                                text.flatten()
                                    .map_or(UNKNOWN, |text| self.literal(Literal::String(text))),
                            );
                            values.extend(subexprs.get(index).map(|value| place(value.identifier)));
                        }
                        Origin::Text(values)
                    }
                    InstructionValue::BinaryExpression {
                        operator: BinaryOperator::Addition,
                        left,
                        right,
                        ..
                    } => {
                        let sides = [left, right].map(|side| place(side.identifier));
                        // What is added to a string becomes one
                        if sides.iter().any(|side| self.is_text(*side, &mut FxHashMap::default())) {
                            Origin::Text(sides.into())
                        } else {
                            Origin::Unknown
                        }
                    }
                    _ => Origin::Unknown,
                }
            }
            _ => Origin::Unknown,
        }
    }
}
