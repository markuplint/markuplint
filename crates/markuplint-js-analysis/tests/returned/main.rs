//! What a function returns, followed through variables, branches and the props it passes on.

use std::{panic, thread};

use markuplint_js_analysis::{
    Analysis, Attribute, Element, Function, Imported, Ingredient, Item, Literal, Origin, Outside, Tag, Value, stack_for,
};
use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::{Scoping, SemanticBuilder};
use oxc_span::{GetSpan, SourceType};

mod branches;
mod calls;
mod closures;
mod constants;
mod control_flow;
mod elements;
mod ingredients;
mod limits;
mod lists;
mod names;
mod objects;
mod programs;
mod values;
mod variables;

/// Writes the origins of what the first function of `source` returns, one string for each, in the order of the source.
fn returned(source: &str) -> Vec<String> {
    returned_by(source, 1).swap_remove(0).1
}

/// Checks that what each function really returns, or something unknown, is in the result. That is less than to say what the
/// result is, and right whatever is followed one day.
fn assert_has<const N: usize>(expected: [(&str, &str); N]) {
    for (source, real) in expected {
        let result = returned(source);
        assert!(
            result.iter().any(|origin| origin == real || origin == "?"),
            "{source}: {result:?}"
        );
    }
}

/// The same for the functions of `source`, up to `count` of them, each with its own text.
fn returned_by(source: &str, count: usize) -> Vec<(String, Vec<String>)> {
    // A script, unless it has an `import` or an `export`
    returned_in(SourceType::tsx(), source, count)
}

/// The same for a file of this type. It takes no more stack than the analysis asks for.
fn returned_in(source_type: SourceType, source: &str, count: usize) -> Vec<(String, Vec<String>)> {
    on_the_stack_for(source, || returned_here(source_type, source, count))
}

fn on_the_stack_for<T: Send>(source: &str, run: impl FnOnce() -> T + Send) -> T {
    thread::scope(|scope| {
        thread::Builder::new()
            .stack_size(stack_for(source.len()))
            .spawn_scoped(scope, run)
            .unwrap()
            .join()
            .unwrap_or_else(|payload| panic::resume_unwind(payload))
    })
}

/// What the first function of a source returns is made of, where it is not told.
fn ingredients(source: &str) -> Vec<String> {
    on_the_stack_for(source, || {
        let result = for_functions(SourceType::tsx(), source, 1, |function, scoping| {
            let mut writer = Writer::new(function, scoping);
            let values = function.ingredients(function.result());
            let written = values.into_iter().map(|Ingredient { value, is_input }| {
                let written = writer.value(value);
                if is_input { format!("({written})") } else { written }
            });
            written.collect()
        });
        result.into_iter().flat_map(|(_, result)| result).collect()
    })
}

/// The elements and the fragments that the first function of a source makes.
fn elements(source: &str) -> Vec<String> {
    on_the_stack_for(source, || {
        let result = for_functions(SourceType::tsx(), source, 1, |function, scoping| {
            Writer::new(function, scoping).all(function.elements())
        });
        result.into_iter().flat_map(|(_, result)| result).collect()
    })
}

fn returned_here(source_type: SourceType, source: &str, count: usize) -> Vec<(String, Vec<String>)> {
    for_functions(source_type, source, count, |function, scoping| {
        Writer::new(function, scoping).all(function.returned())
    })
}

/// Asks something of the first functions of a source. Each has the text of the function with it.
fn for_functions(
    source_type: SourceType,
    source: &str,
    count: usize,
    ask: impl Fn(&Function<'_>, &Scoping) -> Vec<String>,
) -> Vec<(String, Vec<String>)> {
    let allocator = Allocator::default();
    let parsed = Source::from_str(source, source_type, &allocator).parse();
    assert!(parsed.diagnostics.is_empty(), "{:?}", parsed.diagnostics);
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    let shared = Allocator::default();
    let analysis = Analysis::new(&semantic, &shared);
    let memory = Allocator::default();
    let functions = semantic.nodes().iter().filter_map(|node| {
        let result = match analysis.function(node.id(), &memory)? {
            Ok(function) => ask(&function, semantic.scoping()),
            Err(failure) => vec![failure.to_string()],
        };
        Some((node.kind().span().source_text(source).to_owned(), result))
    });
    functions.take(count).collect()
}

/// `?` is something unknown, and `…` a value that is a part of itself, as one in a loop can be.
struct Writer<'f, 'a> {
    function: &'f Function<'a>,
    scoping: &'f Scoping,
    around: Vec<Value>,
}

impl<'f, 'a> Writer<'f, 'a> {
    fn new(function: &'f Function<'a>, scoping: &'f Scoping) -> Self {
        Self {
            function,
            scoping,
            around: vec![],
        }
    }

    fn all(&mut self, origins: Vec<Origin<'a>>) -> Vec<String> {
        origins.into_iter().map(|origin| self.origin(origin)).collect()
    }

    fn value(&mut self, value: Value) -> String {
        if self.around.contains(&value) {
            return "…".to_owned();
        }
        self.around.push(value);
        let text = self.all(self.function.origins(value)).join("|");
        self.around.pop();
        text
    }

    fn children(&mut self, children: Vec<Value>) -> String {
        children
            .into_iter()
            .map(|child| ["[", &self.value(child), "]"].concat())
            .collect()
    }

    fn origin(&mut self, origin: Origin<'a>) -> String {
        match origin {
            Origin::Element(element) => self.element(element),
            Origin::Fragment { children, .. } => format!("<>{}", self.children(children)),
            Origin::Param(index) => format!("param{index}"),
            Origin::Property { object, name } => format!("{}.{name}", self.value(object)),
            Origin::Rest { object, taken } => format!("rest({} without {})", self.value(object), taken.join(",")),
            Origin::Object(parts) => format!("{{{}}}", self.attributes(parts).join(" ")),
            Origin::List(items) => {
                let items: Vec<_> = items
                    .into_iter()
                    .map(|item| match item {
                        Item::One(value) => self.value(value),
                        Item::Each(list) => format!("...{}", self.value(list)),
                        Item::Any(value) => format!("{}*", self.value(value)),
                    })
                    .collect();
                format!("list({})", items.join(", "))
            }
            Origin::Function(_) => "function".to_owned(),
            Origin::Literal(Literal::String(text)) => format!("'{text}'"),
            Origin::Literal(Literal::Boolean(value)) => value.to_string(),
            Origin::Literal(Literal::Number(number)) => number.value().to_string(),
            Origin::Literal(literal) => format!("{literal:?}").to_lowercase(),
            Origin::Text(parts) => {
                let parts: Vec<_> = parts.into_iter().map(|part| self.value(part)).collect();
                format!("text({})", parts.join(" + "))
            }
            Origin::Falsy => "falsy".to_owned(),
            Origin::This => "this".to_owned(),
            Origin::Outside(Outside::Import { module, name }) => match name {
                Imported::Module => format!("import({module})"),
                Imported::Export(name) => format!("import({module}).{name}"),
            },
            Origin::Outside(Outside::Variable(symbol)) => format!("variable({})", self.scoping.symbol_name(symbol)),
            Origin::Outside(Outside::Global(name)) => format!("global({name})"),
            Origin::Unknown => "?".to_owned(),
        }
    }

    fn element(&mut self, element: Element<'a>) -> String {
        let tag = match element.tag {
            Tag::Name(name) => name.to_owned(),
            Tag::Value(value) => format!("{{{}}}", self.value(value)),
        };
        let opening: Vec<_> = std::iter::once(tag)
            .chain(self.attributes(element.attributes))
            .collect();
        format!("<{}>{}", opening.join(" "), self.children(element.children))
    }

    fn attributes(&mut self, attributes: Vec<Attribute<'a>>) -> Vec<String> {
        attributes
            .into_iter()
            .map(|attribute| match attribute {
                Attribute::Named { name, value } => format!("{name}={}", self.value(value)),
                Attribute::Spread(value) => format!("...{}", self.value(value)),
            })
            .collect()
    }
}
