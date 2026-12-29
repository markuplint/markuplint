//! Which of the diagnostics of Oxc make a source unreadable, and the place that they are reported at.

use oxc_allocator::Allocator;
use oxc_diagnostics::OxcDiagnostic;

use crate::parse::{Language, parse_with_oxc};

/// Why a source is not linted.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SyntaxError {
    pub message: String,
    /// The place to look at, in the unit of what was read: bytes for [`SourceTree::read`](crate::SourceTree::read), and
    /// UTF-16 code units for [`mlast::read`](crate::mlast::read) and [`templates::read`](crate::templates::read).
    pub offset: usize,
}

impl SyntaxError {
    pub(crate) fn html_comment(start: u32) -> Self {
        Self {
            message: "HTML comments are not allowed".to_owned(),
            offset: start as usize,
        }
    }
}

/// The diagnostics that Oxc gives and goes on after for a source that `typescript-estree` reads, as it leaves them to the
/// type checker, by the number that the error has there.
///
/// The tree is whole after each of these, so the markup is linted. `typescript-estree` refuses some of the sources that
/// have one; they are read here. A diagnostic that is neither here nor in [`ACCEPTED_MESSAGES`] is a syntax error.
const ACCEPTED_CODES: &[&str] = &[
    "1009", "1015", "1016", "1019", "1029", "1030", "1035", "1036", "1038", "1039", "1040", "1047", "1049", "1051",
    "1063", "1079", "1092", "1093", "1094", "1095", "1096", "1141", "1147", "1183", "1184", "1194", "1221", "1222",
    "1243", "1248", "1257", "1268", "1276", "1277", "1316", "1319", "1337", "1354", "1502", "1546", "2206", "2207",
    "2368", "2371", "2398", "2414", "2427", "2431", "2452", "2457", "2566", "2681", "2730", "2784", "5085", "5086",
    "5087", "17000", "18007", "18010", "18019", "18041",
];

/// Those that have no number, or one that a syntax error has too, by a part of the message that does not vary.
const ACCEPTED_MESSAGES: &[&str] = &[
    " accessor cannot have an initializer.",
    " accessor cannot have rest parameter.",
    " accessor must not have any formal parameters.",
    " as an identifier in a generator context",
    " as an identifier in an async context",
    " declaration can only be used at the top level of a module",
    " declaration cannot appear in the bare case statement.",
    " is a reserved word that cannot be used here.",
    " is not allowed in property names",
    " is only allowed within async functions and at the top levels of modules",
    " loops are only allowed within async functions and at the top levels of modules",
    " modifier cannot appear on class elements of this kind.",
    " statement may not be `async`",
    "'new super()' is not allowed",
    "A 'yield' expression is only allowed in a generator body.",
    "A reserved word cannot be used as an exported binding without `from`",
    "A rest element cannot have an initializer.",
    "A rest parameter cannot have an initializer.",
    "A rest parameter or binding pattern may not have a trailing comma.",
    "Async functions can only be declared at the top level or inside a block",
    "Classes can't have an element named '#constructor'",
    "Classes may not have a static property named 'prototype'",
    "Constructor can't be a generator",
    "Constructor can't have get/set modifier",
    "Declaration cannot appear in a single-statement context",
    "Decorators are not valid here.",
    "Decorators may not appear after 'export' or 'export default' if they also appear before 'export'.",
    "Duplicate import attribute key ",
    "Expression must be enclosed in parentheses to be used as a decorator.",
    "Generators can only be declared at the top level or inside a block",
    "Index signature declarations may not have a trailing comma.",
    "Invalid left-hand side in assignment",
    "Invalid rest element target in destructuring assignment",
    "Lexical declaration cannot appear in a single-statement context",
    "Line terminator not permitted before arrow",
    "Logical expressions and coalesce expressions cannot be mixed",
    "Missing initializer in const declaration",
    "Missing initializer in destructuring declaration",
    "Private fields cannot be accessed on super",
    "Tagged template expressions are not permitted in an optional chain",
    "Unexpected new.target expression",
    "Using declarations may not have binding patterns.",
];

const NO_CLOSING_TAG: &str = "Expected corresponding ";

/// `({ a = 1 })` is wrong when no `=` or `=>` follows, which nobody can say of a source that was not read to its end.
const NOT_A_PATTERN: &str = "Invalid assignment in object literal";

/// How many characters of an unexpected token are shown: it can be a whole string.
const LONGEST_FOUND: usize = 20;

/// Finds the first thing that makes a source unreadable. The text is what was parsed in its place, which is as long.
pub(crate) fn find(
    source: &str,
    text: &str,
    language: Language,
    diagnostics: &[OxcDiagnostic],
    is_fatal: bool,
) -> Option<SyntaxError> {
    // Oxc gives those of its lexer before those of its parser, and after both those that depend on whether the source is
    // a module, so the first is found by its place. So is what it stopped at, which counts whatever it is: the last.
    let place = |diagnostic: &&OxcDiagnostic| {
        let start = label(diagnostic, 0).map_or(source.len(), |(start, _)| start);
        // What is missing is marked where it should be, and what follows is what it is missed at
        source.len() - source[start..].trim_start().len()
    };
    diagnostics
        .iter()
        .filter(|diagnostic| !(is_accepted(diagnostic) || is_fatal && diagnostic.message == NOT_A_PATTERN))
        .min_by_key(place)
        .or_else(|| diagnostics.iter().max_by_key(place).filter(|_| is_fatal))
        .map(|diagnostic| locate(source, text, language, diagnostic))
}

fn is_accepted(diagnostic: &OxcDiagnostic) -> bool {
    diagnostic
        .code
        .number
        .as_deref()
        .is_some_and(|number| ACCEPTED_CODES.contains(&number))
        || ACCEPTED_MESSAGES.iter().any(|part| diagnostic.message.contains(part))
}

fn locate(source: &str, text: &str, language: Language, diagnostic: &OxcDiagnostic) -> SyntaxError {
    let (start, end) = label(diagnostic, 0).unwrap_or((source.len(), source.len()));
    let message = diagnostic.message.to_string();
    let found = source.get(start..end).unwrap_or_default();

    if message.starts_with(NO_CLOSING_TAG) {
        // The end tag of an element that is around the one which is not closed. Before the name that is marked, it has only
        // its `</`, space and comments, and a comment can have a `<` too.
        let tag = source[..start]
            .rmatch_indices('<')
            .map(|(at, _)| at)
            .find(|at| tag_name(&source[*at..start]).is_empty())
            .filter(|_| !found.starts_with('<'))
            .unwrap_or(start);
        let mut open = unclosed(&text[..tag]).into_iter();
        if let (Some(inner), Some(outer)) = (open.next(), open.next())
            && tag_name(&outer.marked) == tag_name(found)
        {
            return inner.error;
        }
    }
    if message == "Unexpected token" {
        // Where only text is left, what the parser wants is the end tag
        if language == Language::Jsx
            && let Some(open) = unclosed(text).into_iter().next()
        {
            return open.error;
        }
        return SyntaxError {
            message: match found.lines().next() {
                Some(line) if line.chars().nth(LONGEST_FOUND).is_some() => {
                    let shown: String = line.chars().take(LONGEST_FOUND).collect();
                    format!("{message} `{shown}…`")
                }
                Some(line) => format!("{message} `{line}`"),
                None => "Unexpected end of file".to_owned(),
            },
            offset: start,
        };
    }
    if message.starts_with("Unterminated") && !message.contains("regular expression") {
        // It is missed where the rest has been read, and not where it starts. That is the end of the line for a string,
        // whose line break Oxc counts in, and the end of the file for a template, a comment or the value of an attribute.
        let is_line = found.starts_with(['"', '\''])
            && found.ends_with(['\n', '\r'])
            && (end < source.len() || !goes_on(text, start, language));
        return SyntaxError {
            message,
            offset: if is_line { end - 1 } else { end },
        };
    }
    SyntaxError { message, offset: start }
}

/// Whether what starts at `start` and is not terminated has all that follows in it.
fn goes_on(source: &str, start: usize, language: Language) -> bool {
    let longer = [source, " "].concat();
    let allocator = Allocator::default();
    parse_with_oxc(&allocator, &longer, language)
        .diagnostics
        .iter()
        .any(|diagnostic| label(diagnostic, 0) == Some((start, longer.len())))
}

fn label(diagnostic: &OxcDiagnostic, index: usize) -> Option<(usize, usize)> {
    let label = diagnostic.labels.get(index)?;
    let start = label.offset() as usize;
    Some((start, start + label.len() as usize))
}

/// The name in what Oxc marks of a tag: that is the name as it is written, with the space and the comments that it can
/// have, and for a fragment the whole tag.
fn tag_name(marked: &str) -> String {
    let mut name = String::new();
    let mut rest = marked;
    while let Some(ch) = rest.chars().next() {
        let comment = if let Some(inside) = rest.strip_prefix("/*") {
            inside.find("*/").map(|at| at + 4)
        } else if rest.starts_with("//") {
            rest.find(['\n', '\r', '\u{2028}', '\u{2029}'])
        } else {
            None
        };
        if !ch.is_whitespace() && !matches!(ch, '<' | '/' | '>' | '\u{feff}') {
            name.push(ch);
        }
        rest = &rest[comment.unwrap_or(ch.len_utf8())..];
    }
    name
}

struct Unclosed {
    marked: String,
    error: SyntaxError,
}

/// The two innermost elements that are open at the end of a source, the inner one first. An end tag that fits none makes
/// the parser say which element it is in.
fn unclosed(source: &str) -> Vec<Unclosed> {
    let closed = [source, "</_></_>"].concat();
    let allocator = Allocator::default();
    parse_with_oxc(&allocator, &closed, Language::Jsx)
        .diagnostics
        .iter()
        .filter(|diagnostic| diagnostic.message.starts_with(NO_CLOSING_TAG))
        .filter_map(|diagnostic| {
            let (start, end) = label(diagnostic, 1)?;
            Some(Unclosed {
                marked: closed[start..end].to_owned(),
                error: SyntaxError {
                    message: diagnostic.message.to_string(),
                    offset: start,
                },
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tree::{Kind, SourceTree};

    /// A source for each of the accepted diagnostics, in their order.
    const EXAMPLES: &[(&str, &str)] = &[
        ("1009", "a<b,>()"),
        ("1015", "class A { f(a? = 0) {} }"),
        ("1016", "function f(a?, b) {}"),
        ("1019", "interface A { [a?: string]: 1 }"),
        ("1029", "class A { static public a }"),
        ("1030", "declare declare let a"),
        ("1035", "module 'a' {}"),
        ("1036", "declare namespace A { ; }"),
        ("1038", "declare namespace A { declare let a }"),
        ("1039", "declare class A { a = 1 }"),
        ("1040", "class A extends B { override declare a }"),
        ("1047", "function f(...a?) {}"),
        ("1049", "({ set a() {} })"),
        ("1051", "class A { set a(b?) {} }"),
        ("1063", "namespace A { export = B }"),
        ("1079", "declare import a = b"),
        ("1092", "class A { constructor<T>() {} }"),
        ("1093", "class A { constructor(): B {} }"),
        ("1094", "class A { get a<T>() {} }"),
        ("1095", "class A { set a(b): void {} }"),
        ("1096", "interface A { [a: string, b: string]: 1 }"),
        ("1141", "type A = import(B)"),
        ("1147", "namespace A { import b = require('b') }"),
        ("1183", "declare function f() {}"),
        ("1184", "class A { public static {} }"),
        ("1194", "namespace A { export * from 'b' }"),
        ("1221", "declare class A { *a() }"),
        ("1222", "class A { *a(); *a() {} }"),
        ("1243", "abstract class A { private abstract a }"),
        ("1248", "class A { const a = 1 }"),
        ("1257", "type A = [a?: 1, b: 2]"),
        ("1268", "interface A { [a: boolean]: 1 }"),
        ("1276", "class A { accessor a? = 1 }"),
        ("1277", "type A<const T> = 1"),
        ("1316", "namespace A { export as namespace B }"),
        ("1319", "namespace A { export default 1 }"),
        ("1337", "interface A { [a: 'b']: 1 }"),
        ("1354", "type A = readonly B"),
        ("1502", "/a/uv"),
        ("1546", "declare namespace A { await using a = b }"),
        ("2206", "import type { type a } from 'a'"),
        ("2207", "export type { type a } from 'a'"),
        ("2368", "function f<string>() {}"),
        ("2371", "declare function f(a = 1)"),
        ("2398", "class A { constructor(public constructor) {} }"),
        ("2414", "class any {}"),
        ("2427", "interface string {}"),
        ("2431", "enum string {}"),
        ("2452", "enum A { '1' }"),
        ("2457", "type undefined = 1"),
        ("2566", "let { ...a: b } = c"),
        ("2681", "class A { constructor(this: B) {} }"),
        ("2730", "(this: A) => b"),
        ("2784", "interface A { get a(this: B) }"),
        ("5085", "type A = [...a?: 1[]]"),
        ("5086", "type A = [a: 1?]"),
        ("5087", "type A = [a: ...1[]]"),
        ("17000", "<a b={} />"),
        ("18007", "<a>{1, 2}</a>"),
        ("18010", "class A { public #a }"),
        ("18019", "class A { declare #a }"),
        ("18041", "class A { static { return } }"),
        (" accessor cannot have an initializer.", "({ set a(b = 1) {} })"),
        (" accessor cannot have rest parameter.", "({ set a(...b) {} })"),
        (" accessor must not have any formal parameters.", "({ get a(b) {} })"),
        (" as an identifier in a generator context", "(function* yield() {})"),
        (" as an identifier in an async context", "async await => {}"),
        (
            " declaration can only be used at the top level of a module",
            "if (a) import 'a'",
        ),
        (
            " declaration cannot appear in the bare case statement.",
            "switch (a) { case 1: using b = c }",
        ),
        (
            " is a reserved word that cannot be used here.",
            "import { a as yield } from 'a'",
        ),
        (" is not allowed in property names", "interface A { #a: 1 }"),
        (
            " is only allowed within async functions and at the top levels of modules",
            "() => await a",
        ),
        (
            " loops are only allowed within async functions and at the top levels of modules",
            "function f() { for await (a of b); }",
        ),
        (
            " modifier cannot appear on class elements of this kind.",
            "class A { export a() {} }",
        ),
        (" statement may not be `async`", "for (async of a);"),
        (
            "'new super()' is not allowed",
            "class A extends B { constructor() { new super() } }",
        ),
        ("A 'yield' expression is only allowed in a generator body.", "yield 1"),
        (
            "A reserved word cannot be used as an exported binding without `from`",
            "export { default }",
        ),
        ("A rest element cannot have an initializer.", "let [...a = 1] = b"),
        (
            "A rest parameter cannot have an initializer.",
            "function f(...a = 1) {}",
        ),
        (
            "A rest parameter or binding pattern may not have a trailing comma.",
            "function f(...a,) {}",
        ),
        (
            "Async functions can only be declared at the top level or inside a block",
            "a: async function f() {}",
        ),
        (
            "Classes can't have an element named '#constructor'",
            "class A { #constructor }",
        ),
        (
            "Classes may not have a static property named 'prototype'",
            "class A { static prototype() {} }",
        ),
        ("Constructor can't be a generator", "class A { *constructor() {} }"),
        (
            "Constructor can't have get/set modifier",
            "class A { get constructor() {} }",
        ),
        (
            "Declaration cannot appear in a single-statement context",
            "if (a) interface A {}",
        ),
        ("Decorators are not valid here.", "class A { @a static {} }"),
        (
            "Decorators may not appear after 'export' or 'export default' if they also appear before 'export'.",
            "@a export @b class A {}",
        ),
        (
            "Duplicate import attribute key ",
            "import a from 'a' with { type: 'b', type: 'c' }",
        ),
        (
            "Expression must be enclosed in parentheses to be used as a decorator.",
            "@a?.b class A {}",
        ),
        (
            "Generators can only be declared at the top level or inside a block",
            "a: function* f() {}",
        ),
        (
            "Index signature declarations may not have a trailing comma.",
            "interface A { [a: string,]: 1 }",
        ),
        ("Invalid left-hand side in assignment", "[a] += b"),
        (
            "Invalid rest element target in destructuring assignment",
            "({ ...{} } = {})",
        ),
        (
            "Lexical declaration cannot appear in a single-statement context",
            "if (a) const b = 1",
        ),
        ("Line terminator not permitted before arrow", "()\n=> a"),
        (
            "Logical expressions and coalesce expressions cannot be mixed",
            "a ?? b || c",
        ),
        ("Missing initializer in const declaration", "const a"),
        ("Missing initializer in destructuring declaration", "let {}"),
        (
            "Private fields cannot be accessed on super",
            "class A extends B { #a; b() { super.#a } }",
        ),
        (
            "Tagged template expressions are not permitted in an optional chain",
            "a?.`b`",
        ),
        ("Unexpected new.target expression", "new.target"),
        (
            "Using declarations may not have binding patterns.",
            "async () => { await using { a } = b }",
        ),
    ];

    #[test]
    fn each_accepted_diagnostic_is_given_by_oxc_for_a_source_that_is_read() {
        let accepted: Vec<&str> = ACCEPTED_CODES.iter().chain(ACCEPTED_MESSAGES).copied().collect();
        assert_eq!(EXAMPLES.iter().map(|(entry, _)| *entry).collect::<Vec<_>>(), accepted);
        let mut faults = Vec::new();
        for (entry, source) in EXAMPLES {
            let allocator = Allocator::default();
            let given = parse_with_oxc(&allocator, source, Language::Jsx).diagnostics;
            let is_given = given.iter().any(|diagnostic| {
                diagnostic.code.number.as_deref() == Some(*entry) || diagnostic.message.contains(entry)
            });
            // Nothing after it is lost
            let result = SourceTree::read(&format!("{source}\n;<x-a/>"));
            let is_whole = result.is_ok_and(|tree| {
                tree.nodes
                    .iter()
                    .any(|node| matches!(&node.kind, Kind::Element(element) if element.name.as_deref() == Some("x-a")))
            });
            if !is_given || !is_whole {
                faults.push(format!("{entry}: {source}: {given:?}"));
            }
        }
        assert!(faults.is_empty(), "{}", faults.join("\n"));
    }
}
