//! Reads on after a syntax error that the parser gives up at.
//!
//! A file is broken in most of the moments while it is edited. The parser gives nothing of it then, and each component that is
//! imported in it, or through it, would be lost until the statement is finished. So the statements with an error are taken
//! out, and the rest is read.
//!
//! Where a statement starts is told by the lines, as formatted code has it: a line with no more indentation than the first one
//! starts a statement, unless it starts with what can only go on with one. A guess that is wrong costs the statement, as a part
//! of one is an error by itself, and one that ends too early (a comment, a template literal, a body that is not indented) is
//! tried with the lines after it.

/// What the parser makes of a text.
pub enum Outcome {
    /// It gives a tree.
    Read,
    /// It gives up, with the byte where it does.
    GaveUp { at: usize },
}

/// How many lines are taken out of a statement before all of it is.
const REPAIRS: usize = 3;

/// How often the length of the source can be parsed to find the ends of statements that end later than the lines tell. Each
/// attempt is longer than the one before, so without a limit the time would grow with the square of the length.
const WORK: usize = 32;

/// Takes out the statements that the parser gives up at. The parser reads what is left, each statement as it was read alone.
pub fn without_errors(source: &str, parse: impl Fn(&str) -> Outcome) -> String {
    let starts = starts_of_statements(source);
    let end_of = |index: usize| starts.get(index + 1).copied().unwrap_or(source.len());
    let mut pieces: Vec<Piece> = vec![];
    let mut work = source.len().saturating_mul(WORK);
    let mut index = 0;
    while let Some(&start) = starts.get(index) {
        let end = end_of(index);
        let statement = &source[start..end];
        index += 1;
        let at = match parse(statement) {
            Outcome::Read => {
                pieces.push(Piece::as_is(source, start, end));
                continue;
            }
            Outcome::GaveUp { at } => at,
        };
        // What starts the line can be a word that goes on with the statement before (`from`, `else`)
        if let Some(before) = pieces.last_mut().filter(|it| it.end == start)
            && let Some(left) = work.checked_sub(end - before.start)
        {
            work = left;
            if matches!(parse(&source[before.start..end]), Outcome::Read) {
                *before = Piece::as_is(source, before.start, end);
                continue;
            }
        }
        if is_at_end(statement, at) {
            let last = (index..starts.len()).find_map(|last| {
                let longer = &source[start..end_of(last)];
                work = work.checked_sub(longer.len())?;
                match parse(longer) {
                    Outcome::Read => Some(Some(last)),
                    Outcome::GaveUp { at } if is_at_end(longer, at) => None,
                    // Whatever follows, the error is there
                    Outcome::GaveUp { .. } => Some(None),
                }
            });
            if let Some(last) = last.flatten() {
                pieces.push(Piece::as_is(source, start, end_of(last)));
                index = last + 1;
                continue;
            }
        }
        pieces.push(Piece {
            start,
            // Nothing goes on with it
            end: usize::MAX,
            text: repair(statement, at, &parse),
        });
    }
    let mut rest = String::with_capacity(source.len() + pieces.len() * 2);
    let mut can_go_on = false;
    for Piece { text, .. } in &pieces {
        // A statement is not to go on with the one before it, but a comment is to be that of the statement after it
        if can_go_on {
            rest.push_str(";\n");
        }
        rest.push_str(text);
        can_go_on = !is_comment(text);
    }
    rest
}

fn is_comment(text: &str) -> bool {
    text.starts_with("//") || text.starts_with("/*") && text.trim_end().ends_with("*/")
}

/// What is left of a statement, and the part of the source that it is as it was.
struct Piece {
    start: usize,
    end: usize,
    text: String,
}

impl Piece {
    fn as_is(source: &str, start: usize, end: usize) -> Self {
        let text = source[start..end].to_owned();
        Self { start, end, text }
    }
}

/// Takes the lines with an error out of a statement, or all of it.
fn repair(statement: &str, mut at: usize, parse: impl Fn(&str) -> Outcome) -> String {
    let mut text = statement.to_owned();
    for _ in 0..REPAIRS {
        at = text.floor_char_boundary(at);
        let start = text[..at].rfind('\n').map_or(0, |index| index + 1);
        let end = text[at..].find('\n').map_or(text.len(), |index| at + index);
        text.replace_range(start..end, &blank(&statement[start..end]));
        match parse(&text) {
            Outcome::Read => return text,
            Outcome::GaveUp { at: next } => at = next,
        }
    }
    blank(statement)
}

/// The offsets at which the statements start, as far as the lines tell. The first is that of the source.
fn starts_of_statements(source: &str) -> Vec<usize> {
    let mut starts = vec![0];
    let mut indentation = None;
    let mut offset = 0;
    for line in source.split_inclusive('\n') {
        let code = line.trim_start();
        if let Some(first) = code.chars().next() {
            let width = line.len() - code.len();
            let is_start = match indentation {
                None => {
                    indentation = Some(width);
                    false
                }
                Some(least) => width <= least && !")]}>.,?:|&+-*%=".contains(first),
            };
            if is_start {
                starts.push(offset);
            }
        }
        offset += line.len();
    }
    starts
}

/// Whether the parser gave up at the last character, or for want of more.
fn is_at_end(text: &str, at: usize) -> bool {
    at + 1 >= text.trim_end().len()
}

/// As many spaces as bytes, but for the line breaks.
fn blank(text: &str) -> String {
    (text.bytes())
        .map(|byte| {
            if matches!(byte, b'\n' | b'\r') {
                char::from(byte)
            } else {
                ' '
            }
        })
        .collect()
}
