//! Runs the passes on the inputs that the React Compiler is tested with.
//!
//! The outputs of upstream are the code after memoization, which says nothing about the graph, so they are not taken in.
//! What is checked is that no input breaks the graph: `for_each_function` verifies the terminals, the predecessors and
//! the SSA form.

use std::{collections::BTreeMap, fs, path::Path, thread};

use markuplint_js_analysis::{Failure, for_each_function};
use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;

const FIXTURES: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../vendor/react-compiler/crates/oxc_react_compiler/fixtures"
);

#[derive(Default, Debug)]
struct Result {
    files: usize,
    not_parsed: Vec<String>,
    analysed: usize,
    unsupported: BTreeMap<String, usize>,
    broken: Vec<String>,
}

#[test]
fn no_input_breaks_the_graph() {
    // Some inputs are nested deeper than the 2 MiB stack of a test thread allows, as upstream says of its own test
    let result = thread::Builder::new()
        .stack_size(16 * 1024 * 1024)
        .spawn(run)
        .unwrap()
        .join()
        .unwrap();

    // `--nocapture` shows what is not supported, and how often
    println!("{result:#?}");
    // The names are upstream's: it has these inputs as known faults of its own
    assert_eq!(
        result.broken,
        [
            "error.bug-invariant-couldnt-find-binding-for-decl.js:41",
            "error.bug-invariant-couldnt-find-binding-for-decl.js:70",
            "error.todo-repro-named-function-with-shadowed-local-same-name.js:0",
            "new-mutability/error.todo-repro-named-function-with-shadowed-local-same-name.js:35",
        ]
    );
    // Upstream has these inputs for what its parser and Babel's do not agree on
    assert!(
        result.not_parsed.iter().all(|name| name.starts_with("error.todo-")),
        "{:?}",
        result.not_parsed
    );
    assert_eq!(result.files, 2196);
    assert_eq!((result.not_parsed.len(), result.analysed), (11, 4744));
}

fn run() -> Result {
    let mut result = Result::default();
    visit(Path::new(FIXTURES), &mut result);
    result
}

fn visit(path: &Path, result: &mut Result) {
    if path.is_dir() {
        let mut entries: Vec<_> = fs::read_dir(path).unwrap().map(|entry| entry.unwrap().path()).collect();
        entries.sort();
        for entry in entries {
            visit(&entry, result);
        }
        return;
    }
    let name = path.strip_prefix(FIXTURES).unwrap().display().to_string();
    let source = fs::read_to_string(path).unwrap();
    result.files += 1;
    let allocator = Allocator::default();
    // Upstream reads every input as TSX, and as a script when its first line says so
    let script = source.lines().next().is_some_and(|line| line.contains("@script"));
    let parsed = Source::from_str(&source, SourceType::tsx().with_module(!script), &allocator).parse();
    if !parsed.diagnostics.is_empty() {
        result.not_parsed.push(name);
        return;
    }
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    for_each_function(&semantic, |span, function| match function {
        Ok(function) => {
            function.returned();
            result.analysed += 1;
        }
        Err(Failure::Unsupported(diagnostics)) => {
            *result.unsupported.entry(diagnostics[0].to_string()).or_default() += 1;
        }
        Err(Failure::Broken(_)) => result.broken.push(format!("{name}:{}", span.start)),
    });
}
