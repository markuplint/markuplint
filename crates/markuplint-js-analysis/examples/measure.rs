//! Measures the passes on the JavaScript and TypeScript files of a directory, and counts the functions that they handle.
//!
//! ```shell
//! cargo run --release --example measure -- <directory>
//! ```

use std::{
    collections::BTreeMap,
    env, fs,
    path::Path,
    thread,
    time::{Duration, Instant},
};

use markuplint_js_analysis::{Failure, Origin, for_each_function};
use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;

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
    broken: Vec<String>,
    unsupported: BTreeMap<String, usize>,
}

fn main() {
    let root = env::args().nth(1).expect("a directory");
    let total = thread::Builder::new()
        .stack_size(16 * 1024 * 1024)
        .spawn(move || {
            let mut total = Total::default();
            visit(Path::new(&root), &mut total);
            total
        })
        .unwrap()
        .join()
        .unwrap();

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
    total.files += 1;
    total.bytes += source.len();
    let allocator = Allocator::default();

    let start = Instant::now();
    let parsed = Source::from_str(&source, source_type, &allocator).parse();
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
    for_each_function(&semantic, |span, function| {
        total.functions += 1;
        match function {
            Ok(function) => {
                let returned = function.returned();
                if returned
                    .iter()
                    .any(|origin| matches!(origin, Origin::Element(_) | Origin::Fragment(_)))
                {
                    total.markup += 1;
                    total.markup_known += usize::from(!returned.contains(&Origin::Unknown));
                }
            }
            Err(Failure::Unsupported(diagnostics)) => {
                *total.unsupported.entry(diagnostics[0].to_string()).or_default() += 1;
            }
            Err(failure) => total
                .broken
                .push(format!("{}:{}: {failure}", path.display(), span.start)),
        }
    });
    total.analysis += start.elapsed();
}
