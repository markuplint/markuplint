use std::rc::Rc;

use oxc_react_compiler::react_compiler_hir::{IdentifierId, InstructionValue, PlaceOrSpread};

use crate::{
    function::{Arguments, Frame, FrameId, Function, Node, UNKNOWN},
    origin::{Imported, Item, Literal, Outside, Value},
    unit::{Kind, Test, Unit},
};

/// How many calls to follow in all, and one in another. The components of some 1,300 npm packages have the same results with
/// ten times as many. What decides is a file that is one bundle, whose functions all call each other: the time that it takes
/// grows with these (the 6 MB of the compiler of TypeScript take 9 seconds, and 43 with 5000 and 50).
const MAX_FRAMES: usize = 500;
const MAX_DEPTH: usize = 10;

/// Of a list with more items than this, `map` is followed once for all of them. Each item is a call of [`MAX_FRAMES`], and a
/// list that is written out for elements hardly ever has more.
const MAX_ITEMS: usize = 20;

/// A function that a call can run.
pub(crate) struct Target {
    unit: usize,
    body: usize,
    around: Option<FrameId>,
}

/// The functions that a call runs, by their frames, and whether there can be others.
#[derive(Clone)]
pub struct Called {
    pub frames: Rc<[FrameId]>,
    pub has_others: bool,
}

impl<'a> Function<'a> {
    /// What a call gives. Nothing when that is not followed.
    pub(crate) fn call(
        &self,
        call: Value,
        frame: FrameId,
        unit: &Unit<'a>,
        receiver: Option<IdentifierId>,
        callee: IdentifierId,
        args: &[PlaceOrSpread],
    ) -> Option<Vec<Value>> {
        if let Some(values) = self.known_call(call, frame, unit, receiver, callee, args) {
            return Some(values);
        }
        let Called { frames, has_others } = self.called(call);
        if frames.is_empty() {
            return None;
        }
        let mut values = vec![];
        for frame in &*frames {
            let returned = self.resolve(self.value(Node::Returned(*frame)));
            values.extend(returned.iter());
        }
        values.extend(has_others.then_some(UNKNOWN));
        Some(values)
    }

    /// What the call of a function from elsewhere gives, when that is one that is known.
    fn known_call(
        &self,
        call: Value,
        frame: FrameId,
        unit: &Unit<'a>,
        receiver: Option<IdentifierId>,
        callee: IdentifierId,
        args: &[PlaceOrSpread],
    ) -> Option<Vec<Value>> {
        let argument = |index: usize| match args.get(..=index)? {
            [before @ .., PlaceOrSpread::Place(place)]
                if before.iter().all(|arg| matches!(arg, PlaceOrSpread::Place(_))) =>
            {
                Some(self.place(frame, place.identifier))
            }
            _ => None,
        };
        if unit.is_global(callee, "Boolean") {
            let value = argument(0)?;
            let of = |test, result| {
                self.any_can_be(value, test)
                    .then(|| self.literal(Literal::Boolean(result)))
            };
            return Some(
                of(Test::Truthy, true)
                    .into_iter()
                    .chain(of(Test::Falsy, false))
                    .collect(),
            );
        }
        let (object, name) = unit.method(callee)?;
        if name == "map" && unit.is_children(object) {
            return self.map_children(call, argument(0)?, argument(1)?);
        }
        // A method of a list throws when it is called without one
        let list = self.place(frame, receiver?);
        match name {
            "map" | "flatMap" => self.map(call, self.list(list)?, argument(0)?, name == "flatMap"),
            "filter" => {
                let list = self.list(list)?;
                let is_boolean =
                    matches!(args, [PlaceOrSpread::Place(test)] if unit.is_global(test.identifier, "Boolean"));
                self.some_items(call, list, is_boolean)
            }
            _ => None,
        }
    }

    /// The value, unless it can be something else than a list: an object with a method of its own, or a module.
    fn list(&self, value: Value) -> Option<Value> {
        let is_other = |source: &Value| {
            self.is_made(*source) && !self.is_list(*source)
                || self
                    .defined(*source, |_, _, _, definition| {
                        matches!(
                            definition.kind,
                            Kind::Outside(Outside::Import {
                                name: Imported::Module,
                                ..
                            })
                        )
                    })
                    .unwrap_or(false)
        };
        (self.is_resolving(value) || !self.resolve(value).iter().any(is_other)).then_some(value)
    }

    /// What each function that a value can be returns for these arguments. Nothing when none of them is known.
    fn results(&self, call: Value, function: Value) -> Option<impl Fn(Rc<[Item]>) -> Value> {
        let (targets, has_others) = self.targets(function);
        (!targets.is_empty()).then_some(move |arguments: Rc<[Item]>| {
            let mut results = vec![];
            for target in &targets {
                results.push(
                    match self.enter_call(target, call, Arguments::Given(arguments.clone())) {
                        Some(frame) => self.value(Node::Returned(frame)),
                        None => UNKNOWN,
                    },
                );
            }
            results.extend(has_others.then_some(UNKNOWN));
            self.one_of(results)
        })
    }

    /// `Children.map(children, function)`. It is no `map` of a list: `null` and `undefined` stay what they are, the function
    /// is given what is in the lists in the children, with `null` for what is not rendered, and a list that it returns is
    /// taken apart.
    fn map_children(&self, call: Value, children: Value, function: Value) -> Option<Vec<Value>> {
        let results = self.results(call, function)?;
        let child = self.value(Node::Within(children));
        let value = results([Item::One(child), Item::One(UNKNOWN)].into());
        let item = self.value(Node::Flat { value, is_deep: true });
        let mut values = vec![self.list_by(call, vec![Item::Any(item)])];
        if self.any_can_be(children, Test::Nullish) {
            values.extend([Literal::Null, Literal::Undefined].map(|literal| self.literal(literal)));
        }
        Some(values)
    }

    /// `list.map(function)`
    fn map(&self, call: Value, list: Value, function: Value, is_flat: bool) -> Option<Vec<Value>> {
        let results = self.results(call, function)?;
        let result = |item: Value| {
            let value = results([item, UNKNOWN, list].map(Item::One).into());
            if is_flat {
                self.value(Node::Flat { value, is_deep: false })
            } else {
                value
            }
        };
        let items = match self.few_items(list) {
            Some(items) if is_flat => items.into_iter().map(|item| Item::Any(result(item))).collect(),
            Some(items) => items.into_iter().map(|item| Item::One(result(item))).collect(),
            None => vec![Item::Any(result(self.value(Node::Item { list, index: None })))],
        };
        Some(vec![self.list_by(call, items)])
    }

    /// The items of a value that is surely one list with these.
    fn few_items(&self, list: Value) -> Option<Vec<Value>> {
        if self.is_resolving(list) {
            return None;
        }
        let [source] = *self.resolve(list) else {
            return None;
        };
        let items = self.items(source).filter(|items| items.len() <= MAX_ITEMS)?;
        let values = items.iter().map(|item| match item {
            Item::One(value) => Some(*value),
            Item::Each(_) | Item::Any(_) => None,
        });
        values.collect()
    }

    /// `list.filter(…)`
    fn some_items(&self, call: Value, list: Value, is_boolean: bool) -> Option<Vec<Value>> {
        if self.is_resolving(list) {
            return None;
        }
        let mut values = vec![];
        for source in &*self.resolve(list) {
            let items = self.items(*source)?;
            let some = items.iter().filter_map(|item| match *item {
                Item::One(value) | Item::Any(value) if is_boolean && !self.any_can_be(value, Test::Truthy) => None,
                Item::One(value) if is_boolean && !self.any_can_be(value, Test::Falsy) => Some(Item::One(value)),
                Item::One(value) | Item::Any(value) => Some(Item::Any(value)),
                Item::Each(list) => Some(Item::Any(self.value(Node::Item { list, index: None }))),
            });
            values.push(self.list_by(call, some.collect()));
        }
        Some(values)
    }

    fn list_by(&self, call: Value, items: Vec<Item>) -> Value {
        let items = items.into();
        self.value(Node::List { call, items })
    }

    /// The functions that a call runs, when it is not a [known one](Self::known_call).
    pub(crate) fn called(&self, call: Value) -> Called {
        if let Some(called) = self.called.borrow().get(&call) {
            return called.clone();
        }
        let unknown = Called {
            frames: Rc::new([]),
            has_others: true,
        };
        // In case the function is what the call gives
        self.called.borrow_mut().insert(call, unknown.clone());
        let given = self.instruction(call, |frame, _, instruction| {
            let (callee, args) = match instruction {
                InstructionValue::CallExpression { callee, args, .. } => (callee, args),
                InstructionValue::MethodCall { property, args, .. } => (property, args),
                _ => return None,
            };
            Some((self.place(frame, callee.identifier), self.given(frame, args)))
        });
        let Some((callee, arguments)) = given.flatten() else {
            return unknown;
        };
        let (targets, mut has_others) = self.targets(callee);
        let mut frames = vec![];
        for target in &targets {
            match self.enter_call(target, call, Arguments::Given(arguments.clone())) {
                Some(frame) => frames.push(frame),
                None => has_others = true,
            }
        }
        let found = Called {
            frames: frames.into(),
            has_others,
        };
        if self.has_steps() {
            self.called.borrow_mut().insert(call, found.clone());
        } else {
            self.called.borrow_mut().remove(&call);
        }
        found
    }

    /// The arguments of a call, or the items that are pushed to a list.
    pub(crate) fn given(&self, frame: FrameId, args: &[PlaceOrSpread]) -> Rc<[Item]> {
        args.iter()
            .map(|arg| match arg {
                PlaceOrSpread::Place(place) => Item::One(self.place(frame, place.identifier)),
                PlaceOrSpread::Spread(spread) => Item::Each(self.place(frame, spread.place.identifier)),
            })
            .collect()
    }

    /// The functions that a value can be, and whether it can be something else too.
    pub(crate) fn targets(&self, function: Value) -> (Vec<Target>, bool) {
        let mut targets = vec![];
        let mut has_others = false;
        if self.is_resolving(function) {
            return (targets, true);
        }
        for source in &*self.resolve(function) {
            let target = self.defined(*source, |frame, unit, id, definition| match definition.kind {
                Kind::Outside(Outside::Variable(symbol)) => Some(Target {
                    unit: self.unit_of(self.file.function_of(symbol)?)?,
                    body: 0,
                    around: None,
                }),
                _ => Some(Target {
                    unit: self.frame(frame).unit,
                    body: unit.function(id)?,
                    around: Some(frame),
                }),
            });
            match target.flatten() {
                Some(target) => targets.push(target),
                // To call one of these throws
                None if matches!(self.node(*source), Node::Literal(_)) => {}
                None => has_others = true,
            }
        }
        (targets, has_others)
    }

    /// Nothing for a function that is running already, one whose result is not what it returns, and too many of them.
    pub(crate) fn enter_call(&self, target: &Target, call: Value, arguments: Arguments) -> Option<FrameId> {
        let Target { unit, body, around } = *target;
        let hir = &self.unit(unit).bodies[body].hir;
        if hir.is_async || hir.generator || self.number_of_frames() > MAX_FRAMES || !self.step() {
            return None;
        }
        let Node::Place(caller, _) = self.node(call) else {
            return None;
        };
        for (depth, frame) in self.callers(caller).enumerate() {
            let frame = self.frame(frame);
            if depth > MAX_DEPTH || (frame.unit, frame.body) == (unit, body) {
                return None;
            }
        }
        Some(self.enter(Frame {
            unit,
            body,
            around,
            arguments,
            call: Some(call),
        }))
    }

    /// A frame, and those that it is called from. One whose call is not known counts as called from the function around it.
    pub(crate) fn callers(&self, frame: FrameId) -> impl Iterator<Item = FrameId> {
        std::iter::successors(Some(frame), |frame| {
            let Frame { around, call, .. } = self.frame(*frame);
            match call.map(|call| self.node(call)) {
                Some(Node::Place(caller, _)) => Some(caller),
                _ => around,
            }
        })
    }

    /// The values of each `return` that a call can come to.
    pub(crate) fn returned_by(&self, id: FrameId) -> Vec<Value> {
        let frame = self.frame(id);
        let unit = self.unit(frame.unit);
        let body = &unit.bodies[frame.body];
        let returned = body
            .returned()
            .filter(|(block, _)| self.is_reached(id, &unit, frame.body, *block));
        returned.map(|(_, value)| self.place(id, value)).collect()
    }

    /// The value of a parameter.
    pub(crate) fn argument(&self, arguments: &[Item], index: usize) -> Value {
        for (at, item) in arguments.iter().enumerate() {
            match item {
                Item::One(value) if at == index => return *value,
                Item::One(_) => {}
                Item::Each(_) | Item::Any(_) => return UNKNOWN,
            }
        }
        self.literal(Literal::Undefined)
    }
}
