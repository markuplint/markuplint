//! Runs the passes on the inputs that the React Compiler is tested with.
//!
//! The outputs of upstream are the code after memoization, which says nothing about the graph, so they are not taken in.
//! What is checked is that no input breaks the graph: `Analysis::function` verifies the terminals, the predecessors and
//! the SSA form.

use std::{collections::BTreeMap, fs, path::Path, thread};

use markuplint_js_analysis::{Analysis, Failure, stack_for};
use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::{GetSpan, SourceType};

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
    let mut result = Result::default();
    visit(Path::new(FIXTURES), &mut result);

    println!("{result:#?}");
    assert_eq!(result.broken, [""; 0]);
    assert_eq!(
        result.unsupported,
        BTreeMap::from([
            ("Support member expression chains longer than 500 members".to_owned(), 1),
            ("The 'eval' function is not supported".to_owned(), 2),
        ])
    );
    // Upstream has these inputs for what its parser and Babel's do not agree on
    assert!(
        result.not_parsed.iter().all(|name| name.starts_with("error.todo-")),
        "{:?}",
        result.not_parsed
    );
    // These change with the inputs of another commit of upstream. They are here to find a run that reads less than all
    assert_eq!(result.files, 2196);
    assert_eq!((result.not_parsed.len(), result.analysed), (11, 5100));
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
    thread::scope(|scope| {
        thread::Builder::new()
            .stack_size(stack_for(source.len()))
            .spawn_scoped(scope, || analyse(name, &source, result))
            .unwrap();
    });
}

fn analyse(name: String, source: &str, result: &mut Result) {
    result.files += 1;
    let allocator = Allocator::default();
    // Upstream reads every input as TSX, and as a script when its first line says so
    let script = source.lines().next().is_some_and(|line| line.contains("@script"));
    let parsed = Source::from_str(source, SourceType::tsx().with_module(!script), &allocator).parse();
    if !parsed.diagnostics.is_empty() {
        result.not_parsed.push(name);
        return;
    }
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    let shared = Allocator::default();
    let analysis = Analysis::new(&semantic, &shared);
    let mut memory = Allocator::default();
    for node in semantic.nodes().iter() {
        match analysis.function(node.id(), &memory) {
            None => {}
            Some(Ok(function)) => {
                function.returned();
                result.analysed += 1;
            }
            Some(Err(Failure::Unsupported(diagnostics))) => {
                *result.unsupported.entry(diagnostics[0].to_string()).or_default() += 1;
            }
            Some(Err(failure)) => {
                let start = node.kind().span().start;
                result.broken.push(format!("{name}:{start}: {failure}"));
            }
        }
        memory.reset();
    }
}
