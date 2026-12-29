//! Holds the analysis to what programs returned when JavaScript ran them. How they are made, and how to look at more of
//! them: `scripts/js-analysis/programs.ts`.

use std::{collections::BTreeSet, env, fs};

use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;

use super::returned;

/// The programs of the repository.
const COMMITTED: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/returned/programs.txt");

/// What the analysis says of the programs.
#[derive(Default)]
struct Said {
    /// Where it misses something that the program returned, or has no result.
    wrong: Vec<String>,
    /// Of how many it says exactly what they returned, something more, or something unknown.
    exact: usize,
    more: usize,
    unknown: usize,
}

/// The variable `JS_ANALYSIS_PROGRAMS` can name a file with other programs.
#[test]
fn says_whatever_a_program_returned() {
    let others = env::var("JS_ANALYSIS_PROGRAMS");
    let mut wrong = say(others.as_deref().unwrap_or(COMMITTED)).wrong;
    wrong.sort_by_key(String::len);
    assert!(
        wrong.is_empty(),
        "{} programs, the shortest of them:\n{}",
        wrong.len(),
        wrong[..wrong.len().min(5)].join("\n")
    );
}

/// To say of everything that it is unknown would pass the test above, so this is how much is known. It changes with the
/// programs, and with what the analysis follows: `exact` is not to become less without a reason.
#[test]
fn knows_what_many_of_the_programs_return() {
    let Said {
        exact, more, unknown, ..
    } = say(COMMITTED);
    assert_eq!((exact, more, unknown), (487, 115, 398));
}

fn say(path: &str) -> Said {
    let text = fs::read_to_string(path).unwrap();
    let lines: Vec<_> = text.lines().collect();
    let (programs, rest) = lines.as_chunks();
    assert!(rest.is_empty(), "a program is without what it returned: {rest:?}");
    let mut said = Said::default();
    for [source, outcomes] in programs {
        assert_eq!(unknown_names(source), Vec::<String>::new(), "{source}");
        let origins: BTreeSet<_> = returned(source).into_iter().collect();
        let has_failed = origins
            .iter()
            .any(|origin| origin.starts_with("broken: ") || origin.starts_with("unsupported: "));
        let is_unknown = origins.iter().any(|origin| !is_known(origin));
        let has_falsy = origins.contains("falsy");
        let missing: Vec<_> = outcomes
            .split(' ')
            .filter(|outcome| {
                // Only an element that comes straight through variables and branches has to be named in any case
                let may_be_unknown = is_unknown && !has_failed && !outcome.starts_with('<');
                let is_said = if *outcome == "other" {
                    origins.iter().any(|origin| is_object(origin))
                } else {
                    origins.contains(outcome.trim_start_matches('~'))
                };
                let is_falsy = matches!(*outcome, "null" | "undefined" | "false" | "''") && has_falsy;
                !may_be_unknown && !is_said && !is_falsy
            })
            .collect();
        if !missing.is_empty() {
            said.wrong.push(format!(
                "{source}\n    returned {missing:?} too, and not only {origins:?}"
            ));
        } else if is_unknown {
            said.unknown += 1;
        } else if origins.len() == outcomes.split(' ').count() {
            said.exact += 1;
        } else {
            said.more += 1;
        }
    }
    said
}

/// The names in a program that nothing has. They would be a fault of what makes the programs, and in sloppy mode one that no
/// run shows. `q` is the parameter of `A` for the functions after it.
fn unknown_names(source: &str) -> Vec<String> {
    let allocator = Allocator::default();
    let parsed = Source::from_str(source, SourceType::tsx(), &allocator).parse();
    let semantic = SemanticBuilder::new().build(&parsed.program).semantic;
    let names = semantic.scoping().root_unresolved_references().keys();
    names
        .map(ToString::to_string)
        .filter(|name| !matches!(name.as_str(), "Boolean" | "Object" | "arguments" | "q" | "undefined"))
        .collect()
}

/// An object, a list or a function that the program makes.
fn is_object(origin: &str) -> bool {
    origin.starts_with('{') || origin.starts_with("list(") || origin == "function"
}

/// What `?`, `<e0>.a` and the like stand for can be anything.
fn is_known(origin: &str) -> bool {
    let is_in = |start, end| origin.starts_with(start) && origin.ends_with(end);
    // The object that the input has, and those in it
    let is_of_the_input = origin
        .strip_prefix("param0.o")
        .is_some_and(|names| names.split('.').all(|name| matches!(name, "" | "a" | "b")));
    is_in("<e", '>')
        || is_in("'", '\'')
        || is_of_the_input
        || is_object(origin)
        || matches!(origin, "null" | "undefined" | "true" | "false" | "falsy")
}
