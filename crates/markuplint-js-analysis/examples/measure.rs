//! Measures the passes on the JavaScript and TypeScript files of a directory, and counts the functions that they handle.
//!
//! ```shell
//! cargo run --release --example measure -- <directory> [<seconds>]
//! ```
//!
//! It stops after so many seconds, and says so.

use std::{
    collections::{BTreeMap, HashSet},
    env, fs,
    path::Path,
    process, thread,
    time::{Duration, Instant},
};

use markuplint_js_analysis::{Analysis, Attribute, Failure, Function, Item, Origin, Tag, Value, stack_for};
use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::{GetSpan, SourceType};

/// A function that takes longer is named while the rest is measured.
const SLOW: Duration = Duration::from_millis(200);

#[derive(Default)]
struct Total {
    files: usize,
    bytes: usize,
    not_parsed: usize,
    parse: Duration,
    semantic: Duration,
    analysis: Duration,
    functions: usize,
    /// Functions of which at least one result is markup, and those among them with nothing unknown at the top
    markup: usize,
    markup_known: usize,
    /// What those are made of, at any depth: the values that were followed, and those among them with something unknown
    values: usize,
    values_unknown: usize,
    /// The function that took the longest
    slowest: (Duration, String),
    broken: Vec<String>,
    unsupported: BTreeMap<String, usize>,
}

fn main() {
    let root = env::args().nth(1).expect("a directory");
    let mut total = Total::default();
    if let Some(seconds) = env::args().nth(2) {
        let limit = Duration::from_secs(seconds.parse().expect("a number of seconds"));
        thread::spawn(move || {
            thread::sleep(limit);
            println!("stopped after {limit:?}");
            process::exit(1);
        });
    }
    visit(Path::new(&root), &mut total);

    println!(
        "files {} ({} KB), not parsed {}",
        total.files,
        total.bytes / 1024,
        total.not_parsed
    );
    println!(
        "parse {:?}, semantic {:?}, analysis {:?}",
        total.parse, total.semantic, total.analysis
    );
    let unsupported: usize = total.unsupported.values().sum();
    println!(
        "functions {}, unsupported {unsupported}, broken {}",
        total.functions,
        total.broken.len()
    );
    println!(
        "functions that return markup {}, all results known {}",
        total.markup, total.markup_known
    );
    println!(
        "values in the markup {}, with something unknown {}",
        total.values, total.values_unknown
    );
    println!("slowest {:?} {}", total.slowest.0, total.slowest.1);
    let mut reasons: Vec<_> = total.unsupported.into_iter().collect();
    reasons.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    for (reason, count) in reasons {
        println!("{count:6} {reason}");
    }
    for broken in total.broken {
        println!("broken {broken}");
    }
}

fn visit(path: &Path, total: &mut Total) {
    if path.is_dir() {
        if path
            .file_name()
            .is_some_and(|name| name == "node_modules" || name == ".git")
        {
            return;
        }
        let mut entries: Vec<_> = fs::read_dir(path).unwrap().map(|entry| entry.unwrap().path()).collect();
        entries.sort();
        for entry in entries {
            visit(&entry, total);
        }
        return;
    }
    let (Ok(source_type), Ok(source)) = (SourceType::from_path(path), fs::read_to_string(path)) else {
        return;
    };
    // A project may have JSX in its `.js` files, and `from_path` reads them without it
    let source_type = source_type.with_jsx(source_type.is_jsx() || source_type.is_javascript());
    thread::scope(|scope| {
        thread::Builder::new()
            .stack_size(stack_for(source.len()))
            .spawn_scoped(scope, || measure(path, source_type, &source, total))
            .unwrap();
    });
}

fn measure(path: &Path, source_type: SourceType, source: &str, total: &mut Total) {
    total.files += 1;
    total.bytes += source.len();
    let allocator = Allocator::default();

    let start = Instant::now();
    let parsed = Source::from_str(source, source_type, &allocator).parse();
    total.parse += start.elapsed();
    if !parsed.diagnostics.is_empty() {
        total.not_parsed += 1;
        return;
    }

    let start = Instant::now();
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    total.semantic += start.elapsed();

    let start = Instant::now();
    let shared = Allocator::default();
    let analysis = Analysis::new(&semantic, &shared);
    let mut memory = Allocator::default();
    for node in semantic.nodes().iter() {
        let start = Instant::now();
        match analysis.function(node.id(), &memory) {
            None => continue,
            Some(Ok(function)) => {
                let returned = function.returned();
                if returned
                    .iter()
                    .any(|origin| matches!(origin, Origin::Element(_) | Origin::Fragment { .. }))
                {
                    total.markup += 1;
                    total.markup_known += usize::from(!returned.contains(&Origin::Unknown));
                    follow(&function, &returned, total);
                }
            }
            Some(Err(Failure::Unsupported(diagnostics))) => {
                *total.unsupported.entry(diagnostics[0].to_string()).or_default() += 1;
            }
            Some(Err(failure)) => {
                let start = node.kind().span().start;
                total.broken.push(format!("{}:{start}: {failure}", path.display()));
            }
        }
        let time = start.elapsed();
        if time > SLOW {
            // At once, as the whole can take long then
            eprintln!("{time:?} {}:{}", path.display(), node.kind().span().start);
        }
        if time > total.slowest.0 {
            let start = node.kind().span().start;
            total.slowest = (time, format!("{}:{start}", path.display()));
        }
        total.functions += 1;
        memory.reset();
    }
    total.analysis += start.elapsed();
}

/// Follows each value that some markup is made of once.
fn follow<'a>(function: &Function<'a>, returned: &[Origin<'a>], total: &mut Total) {
    let mut seen = HashSet::new();
    let mut pending: Vec<Value> = returned.iter().flat_map(values_of).collect();
    while let Some(value) = pending.pop() {
        if !seen.insert(value) {
            continue;
        }
        let origins = function.origins(value);
        total.values += 1;
        total.values_unknown += usize::from(origins.contains(&Origin::Unknown));
        pending.extend(origins.iter().flat_map(values_of));
    }
}

fn values_of(origin: &Origin<'_>) -> Vec<Value> {
    let of_attribute = |attribute: &Attribute<'_>| match *attribute {
        Attribute::Named { value, .. } | Attribute::Spread(value) => value,
    };
    match origin {
        Origin::Element(element) => {
            let tag = match element.tag {
                Tag::Value(value) => Some(value),
                Tag::Name(_) => None,
            };
            let attributes = element.attributes.iter().map(of_attribute);
            tag.into_iter()
                .chain(attributes)
                .chain(element.children.iter().copied())
                .collect()
        }
        Origin::Fragment { children, .. } => children.clone(),
        Origin::Property { object, .. } | Origin::Rest { object, .. } => vec![*object],
        Origin::Object(attributes) => attributes.iter().map(of_attribute).collect(),
        Origin::List(items) => items
            .iter()
            .map(|item| match *item {
                Item::One(value) | Item::Each(value) | Item::Any(value) => value,
            })
            .collect(),
        _ => vec![],
    }
}
