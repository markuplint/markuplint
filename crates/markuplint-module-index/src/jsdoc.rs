//! The modules in the types that the comments of `JSDoc` say, which TypeScript reads in a file of JavaScript:
//! `@type {import('./a').A}` and `@import { A } from './a'`.
//!
//! It is the grammar of TypeScript for the tags, but the type in the braces is only searched for `import('…')`, not parsed: a
//! type that TypeScript finds an error in can give more here.

use oxc_ast::{AstKind, ast::Program};
use oxc_semantic::Semantic;
use oxc_span::GetSpan;
use rustc_hash::FxHashMap;

/// The modules, each with the place of its comment.
pub fn modules(semantic: &Semantic<'_>, mut found: impl FnMut(u32, &str)) {
    let program = semantic.nodes().program();
    if !program
        .comments
        .iter()
        .any(|it| it.span.source_text(program.source_text).contains("import"))
    {
        return;
    }
    let documented = Documented::new(semantic);
    // What follows each comment and the comments after it
    let mut followed_by = vec![0; program.comments.len()];
    let mut next = (0, 0);
    for (comment, followed_by) in program.comments.iter().zip(&mut followed_by).rev() {
        let rest = &program.source_text[comment.span.end as usize..];
        let place = comment.span.end + u32::try_from(rest.len() - rest.trim_start().len()).unwrap_or_default();
        *followed_by = if place == next.0 && next.0 > 0 { next.1 } else { place };
        next = (comment.span.start, *followed_by);
    }
    // A comment on the line of the token before it belongs to that token
    let mut is_leading = true;
    let mut end = 0;
    for (comment, followed_by) in program.comments.iter().zip(followed_by) {
        let gap = &program.source_text[end as usize..comment.span.start as usize];
        let space = &gap[gap.trim_end().len()..];
        is_leading = is_leading && space.len() == gap.len() || space.contains('\n');
        end = comment.span.end;
        let text = comment.span.source_text(program.source_text);
        if let Some(text) = text.strip_prefix("/**").and_then(|text| text.strip_suffix("*/"))
            && documented.is_documented(program, followed_by, is_leading)
        {
            of_text(text, &mut |module| found(comment.span.start, module));
        }
    }
}

/// The places of what can have a comment of `JSDoc`, each with whether the comment can be on the line of the token before it.
struct Documented(FxHashMap<u32, bool>);

impl Documented {
    fn new(semantic: &Semantic<'_>) -> Self {
        let mut places = FxHashMap::default();
        for node in semantic.nodes().iter() {
            let kind = node.kind();
            let on_the_line = match kind {
                AstKind::FormalParameter(_)
                | AstKind::Function(_)
                | AstKind::ArrowFunctionExpression(_)
                | AstKind::ParenthesizedExpression(_)
                | AstKind::VariableDeclarator(_)
                | AstKind::ExportSpecifier(_) => true,
                AstKind::ObjectProperty(_)
                | AstKind::ObjectMethodProperty(_)
                | AstKind::SpreadElement(_)
                | AstKind::PropertyDefinition(_)
                | AstKind::MethodDefinition(_)
                | AstKind::AccessorProperty(_)
                | AstKind::StaticBlock(_) => false,
                kind if kind.is_statement() || kind.is_declaration() || kind.is_module_declaration() => false,
                _ => continue,
            };
            *places.entry(kind.span().start).or_default() |= on_the_line;
        }
        Self(places)
    }

    fn is_documented(&self, program: &Program<'_>, place: u32, is_leading: bool) -> bool {
        match self.0.get(&place) {
            Some(on_the_line) => is_leading || *on_the_line,
            // The end of the file has the comments that nothing follows
            None => is_leading && program.source_text.get(place as usize..).is_none_or(str::is_empty),
        }
    }
}

fn of_text(text: &str, found: &mut impl FnMut(&str)) {
    let mut lines = text.split('\n');
    let mut text = lines.next().unwrap_or_default().to_owned();
    for line in lines {
        let line = line.trim_start();
        text.push('\n');
        text.push_str(line.strip_prefix('*').unwrap_or(line));
    }
    // A property is one of the type that the tags before it define
    let mut defines = false;
    let mut rest = text.as_str();
    while let Some(at) = next_tag(rest) {
        let tag = &rest[at + 1..];
        let name = &tag[..tag.find(|ch: char| !ch.is_ascii_alphanumeric()).unwrap_or(tag.len())];
        rest = &tag[name.len()..];
        let is_property = matches!(name, "prop" | "property");
        defines = name == "typedef" || defines && is_property;
        match name {
            "import" => {
                let clause = &rest[..next_tag(rest).unwrap_or(rest.len())];
                if let Some(quote) = clause.find(['\'', '"'])
                    && clause[..quote].trim_end().ends_with("from")
                    && let Some(module) = quoted(&clause[quote..])
                {
                    found(module);
                }
            }
            "arg" | "argument" | "param" => rest = named_type(rest, found),
            _ if defines && is_property => rest = named_type(rest, found),
            "type" | "enum" | "this" if !rest.trim_start().starts_with('{') => {
                let (of_tag, after) = rest.split_at(end_of_type(rest));
                rest = after;
                of_type(of_tag, found);
            }
            "type" | "enum" | "this" | "return" | "returns" | "typedef" | "template" | "satisfies" | "throws"
            | "exception" => rest = braces(rest, found),
            // A class, whose name is no type but for its type arguments
            "augments" | "extends" | "implements" => {
                let class = rest.trim_start().trim_start_matches(['{', ' ']);
                let is_name = |ch: char| ch.is_alphanumeric() || matches!(ch, '_' | '$' | '.');
                if class.trim_start_matches(is_name).starts_with('<') {
                    rest = braces(rest, found);
                }
            }
            _ => {}
        }
    }
}

/// The type of a parameter, which is before its name or after it.
fn named_type<'t>(text: &'t str, found: &mut impl FnMut(&str)) -> &'t str {
    let rest = text.trim_start();
    if rest.starts_with('{') {
        return braces(text, found);
    }
    match rest.find(|ch: char| ch.is_whitespace() || ch == '{') {
        Some(end) => braces(&rest[end..], found),
        None => rest,
    }
}

/// Reads the type in the braces that the text starts with, and gives the text after them.
fn braces<'t>(text: &'t str, found: &mut impl FnMut(&str)) -> &'t str {
    let Some(inner) = text.trim_start().strip_prefix('{') else {
        return text;
    };
    let mut depth = 0_usize;
    let mut quote = None;
    for (at, ch) in inner.char_indices() {
        match (quote, ch) {
            (Some(open), _) if ch == open || ch == '\n' => quote = None,
            (None, '\'' | '"' | '`') => quote = Some(ch),
            (None, '{') => depth += 1,
            (None, '}') if depth > 0 => depth -= 1,
            (None, '}') => {
                // The asterisk of a line that starts the type is the type of anything
                if !inner.trim_start_matches([' ', '\t', '\r']).starts_with('\n') {
                    of_type(&inner[..at], found);
                }
                return &inner[at + 1..];
            }
            _ => {}
        }
    }
    text
}

/// The end of a type without braces around it: that of the line, but for one in brackets.
fn end_of_type(text: &str) -> usize {
    let mut depth = 0_usize;
    text.char_indices()
        .find(|(_, ch)| {
            match ch {
                '(' | '[' | '{' | '<' => depth += 1,
                ')' | ']' | '}' | '>' => depth = depth.saturating_sub(1),
                _ => {}
            }
            *ch == '\n' && depth == 0
        })
        .map_or(text.len(), |(at, _)| at)
}

fn of_type(text: &str, found: &mut impl FnMut(&str)) {
    let mut quote = None;
    let mut before = ' ';
    for (at, ch) in text.char_indices() {
        match quote {
            Some(open) if ch == open => quote = None,
            Some(_) => {}
            None if matches!(ch, '\'' | '"' | '`') => quote = Some(ch),
            None => {
                if !(before.is_alphanumeric() || matches!(before, '_' | '$' | '.'))
                    && let Some(rest) = text[at..].strip_prefix("import")
                    && let Some(module) = rest
                        .trim_start()
                        .strip_prefix('(')
                        .and_then(|rest| quoted(rest.trim_start()))
                {
                    found(module);
                }
            }
        }
        before = ch;
    }
}

/// Where the next tag starts: an `@` after a space or at the start, which no backticks are around.
fn next_tag(text: &str) -> Option<usize> {
    let mut in_code = false;
    let mut before = ' ';
    for (at, ch) in text.char_indices() {
        match ch {
            '`' => in_code = !in_code,
            '\n' => in_code = false,
            '@' if !in_code && before.is_whitespace() => return Some(at),
            _ => {}
        }
        before = ch;
    }
    None
}

/// The text of the string that a text starts with.
fn quoted(text: &str) -> Option<&str> {
    let quote = text.chars().next().filter(|ch| matches!(ch, '\'' | '"'))?;
    let text = &text[1..];
    text.find([quote, '\n'])
        .filter(|end| text[*end..].starts_with(quote))
        .map(|end| &text[..end])
}
