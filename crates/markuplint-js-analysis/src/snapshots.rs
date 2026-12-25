//! The graphs of small functions, as text.
//!
//! Each line is an instruction: the values that it makes, what it is, and the values that it takes. `%0` is a value, and
//! `x%1` one of the variable `x`; the numbers are those of the text, in its order.

use std::fmt::Write;

use oxc_react_compiler::react_compiler_hir::{
    BlockId, HirFunction, IdentifierId, IdentifierName, Instruction, InstructionValue, JsxAttribute, JsxTag,
    ObjectPropertyKey, ObjectPropertyOrSpread, ParamPattern, Pattern, Place, PrimitiveValue, PropertyLiteral,
    environment::Environment,
    visitors::{each_instruction_lvalue, each_instruction_operand, each_terminal_operand, each_terminal_successor},
};
use rustc_hash::FxHashMap;

use crate::analysis::tests::with_graph;

fn graph_of(source: &str) -> String {
    with_graph(source, |hir, env| {
        let mut printer = Printer {
            env,
            values: FxHashMap::default(),
            blocks: FxHashMap::default(),
            text: String::new(),
        };
        printer.function(hir, "");
        printer.text
    })
}

struct Printer<'p, 'a> {
    env: &'p Environment<'a>,
    values: FxHashMap<IdentifierId, usize>,
    blocks: FxHashMap<BlockId, usize>,
    text: String,
}

impl Printer<'_, '_> {
    fn value(&mut self, place: &Place) -> String {
        let next = self.values.len();
        let number = *self.values.entry(place.identifier).or_insert(next);
        let name = match &self.env.identifiers[place.identifier].name {
            Some(IdentifierName::Named(name) | IdentifierName::Promoted(name)) => name.as_str(),
            None => "",
        };
        format!("{name}%{number}")
    }

    fn all(&mut self, places: impl IntoIterator<Item = Place>) -> String {
        places
            .into_iter()
            .flat_map(|place| [" ".to_owned(), self.value(&place)])
            .collect()
    }

    fn block(&self, id: BlockId) -> String {
        format!("b{}", self.blocks[&id])
    }

    fn function(&mut self, hir: &HirFunction<'_>, indent: &str) {
        for id in hir.body.blocks.keys() {
            let next = self.blocks.len();
            self.blocks.insert(*id, next);
        }
        for param in &hir.params {
            let (mark, place) = match param {
                ParamPattern::Place(place) => ("", place),
                ParamPattern::Spread(rest) => ("...", &rest.place),
            };
            let value = self.value(place);
            writeln!(self.text, "{indent}param {mark}{value}").unwrap();
        }
        for block in hir.body.blocks.values() {
            let preds: String = block
                .preds
                .iter()
                .flat_map(|pred| [" ".to_owned(), self.block(*pred)])
                .collect();
            let from = if preds.is_empty() { "" } else { " from" };
            writeln!(self.text, "{indent}{}{from}{preds}:", self.block(block.id)).unwrap();
            for phi in &block.phis {
                let result = self.value(&phi.place);
                let operands: String = phi
                    .operands
                    .iter()
                    .flat_map(|(pred, operand)| {
                        [" ".to_owned(), self.block(*pred), ":".to_owned(), self.value(operand)]
                    })
                    .collect();
                writeln!(self.text, "{indent}  {result} = phi{operands}").unwrap();
            }
            for id in &block.instructions {
                self.instruction(&hir.instructions[id.index()], indent);
            }
            let operands = self.all(each_terminal_operand(&block.terminal));
            let next: String = each_terminal_successor(&block.terminal)
                .into_iter()
                .flat_map(|next| [" ".to_owned(), self.block(next)])
                .collect();
            let to = if next.is_empty() { "" } else { " to" };
            writeln!(self.text, "{indent}  {}{operands}{to}{next}", block.terminal).unwrap();
        }
    }

    fn instruction(&mut self, instruction: &Instruction<'_>, indent: &str) {
        let operands = self.all(each_instruction_operand(instruction, self.env));
        let results = self.all(each_instruction_lvalue(instruction));
        let debug = format!("{:?}", instruction.value);
        let kind = debug.split([' ', '(']).next().unwrap();
        let detail = detail(&instruction.value);
        writeln!(self.text, "{indent} {results} = {kind}{detail}{operands}").unwrap();
        if let InstructionValue::FunctionExpression { lowered_func, .. }
        | InstructionValue::ObjectMethod { lowered_func, .. } = &instruction.value
        {
            self.function(&self.env.functions[lowered_func.func], &format!("{indent}    "));
        }
    }
}

/// What tells an instruction from another one of its kind, but for its values.
fn detail(value: &InstructionValue<'_>) -> String {
    match value {
        InstructionValue::Primitive { value, .. } => match value {
            PrimitiveValue::String(text) => format!(" {:?}", text.as_str().unwrap()),
            PrimitiveValue::Number(number) => format!(" {}", number.value()),
            PrimitiveValue::Boolean(value) => format!(" {value}"),
            value => format!(" {value:?}").to_lowercase(),
        },
        InstructionValue::JSXText { value, .. } => format!(" {:?}", value.as_str().unwrap()),
        InstructionValue::BinaryExpression { operator, .. } => format!(" {operator:?}"),
        InstructionValue::UnaryExpression { operator, .. } => format!(" {operator}"),
        InstructionValue::LoadGlobal { binding, .. } => format!(" {}", binding.name()),
        InstructionValue::MetaProperty { meta, .. } => format!(" {meta}"),
        InstructionValue::PropertyLoad { property, .. }
        | InstructionValue::PropertyStore { property, .. }
        | InstructionValue::PropertyDelete { property, .. } => match property {
            PropertyLiteral::String(name) => format!(" .{name}"),
            PropertyLiteral::Number(number) => format!(" .{}", number.value()),
        },
        InstructionValue::Destructure { lvalue, .. } => match &lvalue.pattern {
            Pattern::Array(_) => " [..]".to_owned(),
            Pattern::Object(pattern) => pattern
                .properties
                .iter()
                .map(|property| match property {
                    ObjectPropertyOrSpread::Property(property) => match &property.key {
                        ObjectPropertyKey::String { name, .. } | ObjectPropertyKey::Identifier { name, .. } => {
                            format!(" .{name}")
                        }
                        ObjectPropertyKey::Computed { .. } => " .[]".to_owned(),
                    },
                    ObjectPropertyOrSpread::Spread(_) => " ...".to_owned(),
                })
                .collect(),
        },
        InstructionValue::JsxExpression { tag, props, .. } => {
            let tag = match tag {
                JsxTag::Builtin(tag) => format!(" <{}>", tag.name),
                JsxTag::Place(_) => " <>".to_owned(),
            };
            let props = props.iter().map(|prop| match prop {
                JsxAttribute::Attribute { name, .. } => format!(" {name}="),
                JsxAttribute::SpreadAttribute { .. } => " ...".to_owned(),
            });
            std::iter::once(tag).chain(props).collect()
        }
        _ => String::new(),
    }
}

#[test]
fn joins_what_each_branch_assigns() {
    assert_eq!(
        graph_of("function A(p) { let x; if (p.a) { x = <a/>; } else { x = <b/>; } return x; }"),
        r"param p%0
b0:
  %1 x%2 = DeclareLocal
  %3 = LoadLocal p%0
  %4 = PropertyLoad .a %3
  If %4 to b1 b2
b1 from b0:
  %5 = JsxExpression <a>
  %6 x%7 = StoreLocal %5
  Goto to b3
b2 from b0:
  %8 = JsxExpression <b>
  %9 x%10 = StoreLocal %8
  Goto to b3
b3 from b1 b2:
  x%11 = phi b1:x%7 b2:x%10
  %12 = LoadLocal x%11
  Return %12
"
    );
}

#[test]
fn joins_what_a_loop_carries() {
    assert_eq!(
        graph_of("function A(p) { let x = <a/>; while (p.a()) { x = <b>{x}</b>; } return x; }"),
        r"param p%0
b0:
  %1 = JsxExpression <a>
  %2 x%3 = StoreLocal %1
  While to b1
b1 from b0 b2:
  x%4 = phi b0:x%3 b2:x%5
  %6 = LoadLocal p%0
  %7 = PropertyLoad .a %6
  %8 = MethodCall %6 %7
  Branch %8 to b2 b3
b2 from b1:
  %9 = LoadLocal x%4
  %10 = JsxExpression <b> %9
  %11 x%5 = StoreLocal %10
  Goto to b1
b3 from b1:
  %12 = LoadLocal x%4
  Return %12
"
    );
}

#[test]
fn compares_the_cases_of_a_switch_one_after_the_other() {
    assert_eq!(
        graph_of("function A(p) { switch (p.a) { case 1: p.f(); case 2: return <a/>; default: return null; } }"),
        r"param p%0
b0:
  %1 = LoadLocal p%0
  %2 = PropertyLoad .a %1
  %3 = Primitive 1
  %4 = BinaryExpression StrictEquality %2 %3
  If %4 to b1 b2
b1 from b0:
  %5 = LoadLocal p%0
  %6 = PropertyLoad .f %5
  %7 = MethodCall %5 %6
  Goto to b3
b2 from b0:
  %8 = Primitive 2
  %9 = BinaryExpression StrictEquality %2 %8
  If %9 to b3 b4
b3 from b1 b2:
  %10 = JsxExpression <a>
  Return %10
b4 from b2:
  %11 = Primitive null
  Return %11
b5:
  Unreachable
"
    );
}

#[test]
fn copies_a_finally_for_each_way_out() {
    assert_eq!(
        graph_of("function A(p) { try { p.f(); return <a/>; } catch (e) { p.g(e); } finally { p.h(); } }"),
        r"param p%0
b0:
  %1 #t2%2 = DeclareLocal
  Try #t2%2 to b1
b1 from b0:
  %3 = LoadLocal p%0
  MaybeThrow to b2 b7
b2 from b1:
  %4 = PropertyLoad .f %3
  MaybeThrow to b3 b7
b3 from b2:
  %5 = MethodCall %3 %4
  MaybeThrow to b4 b7
b4 from b3:
  %6 = JsxExpression <a>
  MaybeThrow to b5 b7
b5 from b4:
  %7 #t1%8 = StoreLocal %6
  MaybeThrow to b6 b7
b6 from b5:
  %9 = LoadLocal p%0
  %10 = PropertyLoad .h %9
  %11 = MethodCall %9 %10
  %12 = LoadLocal #t1%8
  Return %12
b7 from b5 b4 b3 b2 b1:
  %13 e%14 = StoreLocal #t2%2
  MaybeThrow to b8 b14
b8 from b7:
  %15 = LoadLocal p%0
  MaybeThrow to b9 b14
b9 from b8:
  %16 = PropertyLoad .g %15
  MaybeThrow to b10 b14
b10 from b9:
  %17 = LoadLocal e%14
  MaybeThrow to b11 b14
b11 from b10:
  %18 = MethodCall %15 %16 %17
  MaybeThrow to b12 b14
b12 from b11:
  Goto to b13
b13 from b12:
  %19 = LoadLocal p%0
  %20 = PropertyLoad .h %19
  %21 = MethodCall %19 %20
  Goto to b15
b14 from b11 b10 b9 b8 b7:
  %22 = LoadLocal p%0
  %23 = PropertyLoad .h %22
  %24 = MethodCall %22 %23
  %25 = Opaque
  Throw %25
b15 from b13:
  %26 = Primitive undefined
  Return %26
"
    );
}

#[test]
fn goes_on_with_the_loop_that_a_label_names() {
    assert_eq!(
        graph_of("function A(p) { a: for (const x of p.b) { for (;;) { if (x) continue a; break a; } } }"),
        r"param p%0
b0:
  %1 = LoadLocal p%0
  %2 = PropertyLoad .b %1
  ForOf to b1
b1 from b0 b7 b9:
  %3 = GetIterator %2
  Goto to b2
b2 from b1:
  %4 = IteratorNext %3 %2
  Branch %4 to b3 b10
b3 from b2:
  %5 x%6 = StoreLocal %4
  For to b4
b4 from b3:
  %7 = Primitive undefined
  Goto to b5
b5 from b4:
  %8 = Primitive true
  Branch %8 to b6 b9
b6 from b5:
  %9 = LoadLocal x%6
  If %9 to b7 b8
b7 from b6:
  Goto to b1
b8 from b6:
  Goto to b10
b9 from b5:
  Goto to b1
b10 from b8 b2:
  %10 = Primitive undefined
  Return %10
"
    );
}

#[test]
fn ends_an_optional_chain_where_it_is_short_circuited() {
    assert_eq!(
        graph_of("function A(p) { return p?.a.b ?? <a/>; }"),
        r"param p%0
b0:
  Logical to b1
b1 from b0:
  Optional to b2
b2 from b1:
  Optional to b3
b3 from b2:
  %1 = LoadLocal p%0
  Branch %1 to b4 b7
b4 from b3:
  %2 = PropertyLoad .a %1
  %3 %4 = StoreLocal %2
  Goto to b5
b5 from b4:
  Branch %4 to b6 b7
b6 from b5:
  %5 = PropertyLoad .b %4
  %6 %7 = StoreLocal %5
  Goto to b8
b7 from b5 b3:
  %8 = Primitive undefined
  %9 %10 = StoreLocal %8
  Goto to b8
b8 from b6 b7:
  %11 = phi b6:%7 b7:%10
  %12 = LoadLocal %11
  %13 = LoadLocal %12
  Branch %13 to b9 b10
b9 from b8:
  %14 %15 = StoreLocal %13
  Goto to b11
b10 from b8:
  %16 = JsxExpression <a>
  %17 %18 = StoreLocal %16
  Goto to b11
b11 from b9 b10:
  %19 = phi b9:%15 b10:%18
  %20 = LoadLocal %19
  Return %20
"
    );
}

#[test]
fn starts_a_hoisted_variable_with_the_function() {
    assert_eq!(
        graph_of("function A(p) { if (p.a) { var x = <a/>; } return x; }"),
        r"param p%0
b0:
  %1 x%2 = DeclareLocal
  %3 = LoadLocal p%0
  %4 = PropertyLoad .a %3
  If %4 to b1 b2
b1 from b0:
  %5 = JsxExpression <a>
  %6 x%7 = StoreLocal %5
  Goto to b2
b2 from b1 b0:
  x%8 = phi b1:x%7 b0:x%2
  %9 = LoadLocal x%8
  Return %9
"
    );
    let several = graph_of("function A() { { var x, w; } for (var v, u, z, y;;); }");
    assert!(
        several.starts_with(
            r"b0:
  %0 x%1 = DeclareLocal
  %2 w%3 = DeclareLocal
  %4 v%5 = DeclareLocal
  %6 u%7 = DeclareLocal
  %8 z%9 = DeclareLocal
  %10 y%11 = DeclareLocal
"
        ),
        "{several}"
    );
}

#[test]
fn has_no_ssa_form_for_a_variable_that_a_closure_writes() {
    assert_eq!(
        graph_of("function A(p) { let x = p.a; const f = () => { x = <b/>; }; f(); return x; }"),
        r"param p%0
b0:
  %1 = LoadLocal p%0
  %2 = PropertyLoad .a %1
  %4 x%3 = StoreContext x%3 %2
  %5 = FunctionExpression
    b1:
      %6 = JsxExpression <b>
      %7 x%3 = StoreContext x%3 %6
      %8 = Primitive undefined
      Return %8
  %9 f%10 = StoreLocal %5
  %11 = LoadLocal f%10
  %12 = CallExpression %11
  %13 = LoadContext x%3
  Return %13
"
    );
}

#[test]
fn gives_a_closure_the_value_of_a_variable_that_is_not_written_again() {
    assert_eq!(
        graph_of("function A(p) { const x = p.a; return () => x; }"),
        r"param p%0
b0:
  %1 = LoadLocal p%0
  %2 = PropertyLoad .a %1
  %3 x%4 = StoreLocal %2
  %5 = FunctionExpression
    b1:
      %6 = LoadLocal x%4
      Return %6
  Return %5
"
    );
}

#[test]
fn gives_a_closure_a_second_variable_for_one_that_is_written_again() {
    assert_eq!(
        graph_of("function A(p) { let x = p.a; const f = () => x; x = p.b; return f; }"),
        r"param p%0
b0:
  %1 = LoadLocal p%0
  %2 = PropertyLoad .a %1
  %3 x%4 = StoreLocal %2
  %6 x%5 = StoreContext x%5 %2
  %7 = FunctionExpression
    b1:
      %8 = LoadContext x%5
      Return %8
  %9 f%10 = StoreLocal %7
  %11 = LoadLocal p%0
  %12 = PropertyLoad .b %11
  %13 x%14 = StoreLocal %12
  %15 x%5 = StoreContext x%5 %12
  %16 = LoadLocal f%10
  Return %16
"
    );
}

#[test]
fn has_the_parts_of_an_element_in_the_order_of_the_source() {
    assert_eq!(
        graph_of("function A({ as: Tag = 'a', ...rest }) { return <Tag {...rest} title=\"b\">c<i/></Tag>; }"),
        r#"param #t0%0
b0:
  %1 = PropertyLoad .as #t0%0
  Ternary to b1
b1 from b0:
  %2 = Primitive undefined
  %3 = BinaryExpression StrictEquality %1 %2
  Branch %3 to b2 b3
b2 from b1:
  %4 = Primitive "a"
  %5 %6 = StoreLocal %4
  Goto to b4
b3 from b1:
  %7 %8 = StoreLocal %1
  Goto to b4
b4 from b2 b3:
  %9 = phi b2:%6 b3:%8
  %10 Tag%11 = StoreLocal %9
  %12 %13 %14 = Destructure .as ... #t0%0
  %15 rest%16 = StoreLocal %14
  %17 = LoadLocal Tag%11
  %18 = LoadLocal rest%16
  %19 = Primitive "b"
  %20 = JSXText "c"
  %21 = JsxExpression <i>
  %22 = JsxExpression <> ... title= %17 %18 %19 %20 %21
  Return %22
"#
    );
}

#[test]
fn declares_a_variable_for_a_class_and_for_an_enum() {
    assert_eq!(
        graph_of("function A(p) { class B {} p.f(class C {}); enum D { e = p.g() } }"),
        r"param p%0
b0:
  %1 = Opaque
  %2 B%3 = StoreLocal %1
  %4 = LoadLocal p%0
  %5 = PropertyLoad .f %4
  %6 = Opaque
  %7 C%8 = StoreLocal %6
  %9 = MethodCall %4 %5 %6
  %10 = LoadLocal p%0
  %11 = PropertyLoad .g %10
  %12 = MethodCall %10 %11
  %13 = Opaque %12
  %14 D%15 = StoreLocal %13
  %16 = Primitive undefined
  Return %16
"
    );
}

#[test]
fn has_the_functions_of_an_object_among_its_properties() {
    assert_eq!(
        graph_of("function A(p) { return { a: p, f() {}, get g() { return p; }, b: null }; }"),
        r"param p%0
b0:
  %1 = LoadLocal p%0
  %2 = ObjectMethod
    b1:
      %3 = Primitive undefined
      Return %3
  %4 = ObjectMethod
    b2:
      %5 = LoadLocal p%0
      Return %5
  %6 = Primitive null
  %7 = ObjectExpression %1 %2 %4 %6
  Return %7
"
    );
}

#[test]
fn reads_and_writes_what_an_update_is_of() {
    assert_eq!(
        graph_of("let x; function A(p) { x++; p.y++; p[p.k]--; let i = 0; i++; return --i; }"),
        r"param p%0
b0:
  %1 = LoadGlobal x
  %2 = Opaque %1
  %3 = StoreGlobal %2
  %4 = LoadLocal p%0
  %5 = PropertyLoad .y %4
  %6 = Opaque %5
  %7 = PropertyStore .y %4 %6
  %8 = LoadLocal p%0
  %9 = LoadLocal p%0
  %10 = PropertyLoad .k %9
  %11 = ComputedLoad %8 %10
  %12 = Opaque %11
  %13 = ComputedStore %8 %10 %12
  %14 = Primitive 0
  %15 i%16 = StoreLocal %14
  %17 i%18 = PostfixUpdateLocal i%16
  %19 i%20 = PrefixUpdateLocal i%18
  Return %19
"
    );
}

#[test]
fn leaves_out_a_branch_that_a_constant_decides() {
    assert_eq!(
        graph_of("function A(p) { const on = !true; if (on) { return <a/>; } return <b/>; }"),
        r"param p%0
b0:
  %1 = Primitive true
  %2 = Primitive false
  %3 on%4 = StoreLocal %2
  %5 = Primitive false
  %6 = JsxExpression <b>
  Return %6
"
    );
}
