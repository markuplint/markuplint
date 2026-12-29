//! What the code puts into a value that it does not tell.

use oxc_react_compiler::react_compiler_hir::{
    InstructionValue, visitors::each_instruction_value_operand_with_functions,
};
use rustc_hash::FxHashSet;

use crate::{
    calls::Called,
    function::{Arguments, Frame, FrameId, Function, Node, UNKNOWN},
    origin::{Attribute, Item, Origin, Value},
    unit::{Kind, Unit},
};

/// What an element is given (`element.props`). The element is not in it.
const PROPS: &str = "props";

/// The methods of a list that give what is in it: the function says which, or in which order.
const CHOOSING: [&str; 5] = ["filter", "find", "findLast", "sort", "toSorted"];

/// A value that the code puts into one that it does not tell.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Ingredient {
    pub value: Value,
    /// Whether it is given to a call beside a function (`f(list, item => <b>{item}</b>)`). What the call gives has what the
    /// function returns for it then, rather than the value itself.
    pub is_input: bool,
}

impl<'a> Function<'a> {
    /// The values that the unknown ones among the origins of `value` are made of, as far as the code tells them: the
    /// arguments of a call, what the functions among those return, what is in an object, the sides of a sum. Each has an
    /// origin that is known, in which there can be something unknown again. What becomes of them is not said: a call can
    /// leave out what it is given.
    pub fn ingredients(&self, value: Value) -> Vec<Ingredient> {
        self.restart();
        let mut found = vec![];
        let mut origins = FxHashSet::default();
        let mut seen = FxHashSet::default();
        let mut pending = vec![Ingredient { value, is_input: false }];
        while let Some(ingredient) = pending.pop() {
            let Ingredient { value: next, is_input } = ingredient;
            if next == UNKNOWN || !seen.insert(ingredient) || !self.step() {
                continue;
            }
            let mut parts = vec![];
            for source in &*self.resolve(next) {
                if *source == UNKNOWN {
                    // What it is made of was lost on the way
                    parts.extend(self.made_of(next));
                } else if !self.is_told(*source) {
                    parts.extend(self.made_of(*source));
                } else if next != value && origins.insert((self.origin(*source), is_input)) {
                    found.push(Ingredient {
                        value: *source,
                        is_input,
                    });
                }
            }
            pending.extend(parts.iter().rev().map(|part| Ingredient {
                value: part.value,
                is_input: is_input || part.is_input,
            }));
        }
        found
    }

    /// Whether the origin of a source is an ingredient, and not only what holds some: a function, an object, a list. A property
    /// is none when it is one of something unknown, or of itself (`a = a.b.c` in a loop).
    fn is_told(&self, source: Value) -> bool {
        let mut source = source;
        let mut seen = FxHashSet::default();
        while seen.insert(source) {
            match self.origin(source) {
                Origin::Unknown | Origin::Function(_) | Origin::Object(_) | Origin::List(_) => return false,
                Origin::Property { object, .. } | Origin::Rest { object, .. } => match *self.resolve(object) {
                    [only] if only != UNKNOWN => source = only,
                    _ => return false,
                },
                _ => return true,
            }
        }
        false
    }

    /// What a value is directly made of.
    fn made_of(&self, value: Value) -> Vec<Ingredient> {
        let values = match self.node(value) {
            Node::Place(..) => {
                return self
                    .defined(value, |frame, unit, _, definition| {
                        self.used_by(value, frame, unit, &definition.kind, definition.body)
                    })
                    .unwrap_or_default();
            }
            Node::Returned(frame) => self.returned_by(frame),
            Node::OneOf(values) => values.to_vec(),
            Node::List { call, items } => std::iter::once(call)
                .chain(items.iter().map(|item| value_of(*item)))
                .collect(),
            Node::Property { object, name } if name != PROPS => vec![object],
            Node::Rest { object: value, .. }
            | Node::Item { list: value, .. }
            | Node::Flat { value, .. }
            | Node::Within(value) => vec![value],
            Node::Object(parts) => {
                let values = parts.iter().map(|part| match *part {
                    Attribute::Named { value, .. } | Attribute::Spread(value) => value,
                });
                values.collect()
            }
            Node::Property { .. } | Node::Unknown | Node::Falsy | Node::Literal(_) => vec![],
        };
        all(values)
    }

    fn used_by(&self, value: Value, frame: FrameId, unit: &Unit<'a>, kind: &Kind<'a>, body: usize) -> Vec<Ingredient> {
        let place = |id| self.place(frame, id);
        let values = match kind {
            Kind::Copy(id) | Kind::Assigned(id) | Kind::Not(id) | Kind::RestOfList(id) => vec![place(*id)],
            Kind::Phi(operands) => operands.iter().map(|(_, id)| place(*id)).collect(),
            Kind::Variable(ids) => ids.iter().map(|id| place(*id)).collect(),
            Kind::Property { object, name } if *name != PROPS => vec![place(*object)],
            Kind::Rest { object: id, .. } | Kind::Item { list: id, .. } => {
                vec![place(*id)]
            }
            Kind::Computed { object, key } => vec![place(*object), place(*key)],
            Kind::Equal { left, right, .. } => vec![place(*left), place(*right)],
            Kind::Param(index) => match self.frame(frame).arguments {
                Arguments::Given(items) => vec![self.argument(&items, *index)],
                Arguments::MadeOf(value) => vec![value],
                Arguments::Own | Arguments::Unknown => vec![],
            },
            Kind::RestOfParams(_) if let Arguments::MadeOf(value) = self.frame(frame).arguments => vec![value],
            Kind::Property { .. }
            | Kind::RestOfParams(_)
            | Kind::Undefined
            | Kind::Boolean
            | Kind::This
            | Kind::Super
            | Kind::Outside(_) => {
                vec![]
            }
            Kind::Instruction(index) => match unit.instruction(body, *index) {
                InstructionValue::FunctionExpression { lowered_func, .. }
                | InstructionValue::ObjectMethod { lowered_func, .. } => {
                    let made = unit.body_of(lowered_func.func).map(|inner| {
                        self.value(Node::Returned(self.enter(Frame {
                            unit: self.frame(frame).unit,
                            body: inner,
                            around: Some(frame),
                            arguments: Arguments::Unknown,
                            call: None,
                        })))
                    });
                    made.into_iter().collect()
                }
                instruction => {
                    let operands = each_instruction_value_operand_with_functions(instruction, Default::default());
                    let operands = operands.iter().map(|operand| place(operand.identifier)).collect();
                    return match instruction {
                        InstructionValue::MethodCall { property, .. }
                            if unit
                                .method(property.identifier)
                                .is_some_and(|(_, name)| CHOOSING.contains(&name)) =>
                        {
                            all(operands)
                        }
                        InstructionValue::CallExpression { .. } | InstructionValue::MethodCall { .. } => {
                            self.used_by_call(value, operands)
                        }
                        _ => all(operands),
                    };
                }
            },
        };
        all(values)
    }

    /// What a call is made of whose function is not known. The functions that it is given are taken to be called with what it is
    /// given beside them.
    fn used_by_call(&self, call: Value, operands: Vec<Value>) -> Vec<Ingredient> {
        let Called { frames, .. } = self.called(call);
        let is_function = |value: &Value| !self.targets(*value).0.is_empty();
        let (functions, inputs): (Vec<_>, Vec<_>) = operands.into_iter().partition(is_function);
        let input = self.one_of(inputs.clone());
        let given = functions
            .iter()
            .flat_map(|function| self.targets(*function).0)
            .filter_map(|target| self.enter_call(&target, call, Arguments::MadeOf(input)));
        let made = frames.iter().copied().chain(given.collect::<Vec<_>>());
        let made = made.map(|frame| Ingredient {
            value: self.value(Node::Returned(frame)),
            is_input: false,
        });
        let inputs = inputs.iter().map(|value| Ingredient {
            value: *value,
            is_input: !functions.is_empty(),
        });
        made.chain(inputs).collect()
    }
}

fn all(values: Vec<Value>) -> Vec<Ingredient> {
    let ingredients = values.into_iter().map(|value| Ingredient { value, is_input: false });
    ingredients.collect()
}

fn value_of(item: Item) -> Value {
    let (Item::One(value) | Item::Each(value) | Item::Any(value)) = item;
    value
}
