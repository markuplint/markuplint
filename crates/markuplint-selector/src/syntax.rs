//! The syntax tree of a selector, as [`postcss-selector-parser`](https://github.com/postcss/postcss-selector-parser) builds it.
//!
//! TS reads every selector with that package, so which text is a selector, how a malformed one is read and what is said
//! of a rejected one are what its parser does, not what Selectors Level 4 says: `h1,,h2`, `[a==b]` and `div*` are
//! read, and `h1/**/,h2` has a comment where `h1 /**/,h2` has none. A selector of a configuration that is rejected
//! fails the file, so a parser of our own that rejects or reads another set of texts gives another lint. This is a
//! port of its `tokenize.js`, `parser.js`, `util/unesc.js` and of the `toString()` of its nodes, which the messages and
//! the arguments of `:model()`, `:role()` and `:aria()` are made of; it keeps the names of the functions, so that a new
//! version of the package can be compared.
//!
//! Only what TS reaches is ported: the default options (not `lossy`, not `safe`) and a selector given as a string,
//! whose errors have no position. [`crate::parser`] reads the tree as TS `selector.ts` does.
//!
//! Known limitation: a namespace that has to be escaped (`1a|b`) is written in a message as the user wrote it, where
//! the package writes it escaped (`\31 a|b`).
//!
//! What the package builds of some hundred texts is in `expected.ndjson`, with which the tests compare the port.
//!
//! `postcss-selector-parser` is Copyright (c) Ben Briggs, under the MIT License, whose text is in `LICENSE` beside that
//! file.

use std::fmt;

/// Why there is no tree.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum SyntaxError {
    /// The parser rejects the text, with this message.
    Rejected(String),
    /// The parser of the package fails on the text with a `TypeError` (`:is(` reads a missing token), which says
    /// nothing of the selector.
    Defect,
}

type Result<T> = std::result::Result<T, SyntaxError>;

fn rejected<T>(message: impl Into<String>) -> Result<T> {
    Err(SyntaxError::Rejected(message.into()))
}

/// The error of `Parser#expected`.
fn expected<T>(description: &str) -> Result<T> {
    rejected(format!("Expected {} {description}.", article(description)))
}

fn article(description: &str) -> &'static str {
    if description.starts_with(['a', 'e', 'i', 'o', 'u']) {
        "an"
    } else {
        "a"
    }
}

// ============================================================
// Tokens
// ============================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TokenKind {
    Space,
    /// A run of `+`, `>`, `~` and `|`.
    Combinator,
    Asterisk,
    Ampersand,
    Bang,
    Comma,
    Equals,
    Dollar,
    Caret,
    OpenSquare,
    CloseSquare,
    Colon,
    Semicolon,
    OpenParenthesis,
    CloseParenthesis,
    Str,
    Comment,
    Slash,
    Word,
}

#[derive(Debug, Clone, Copy)]
struct Token {
    kind: TokenKind,
    start: usize,
    end: usize,
}

fn is_space(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\n' | b'\r' | 0x0C)
}

fn is_combinator(byte: u8) -> bool {
    matches!(byte, b'+' | b'>' | b'~' | b'|')
}

/// Every delimiter is an ASCII character, so the text is read by byte.
fn tokenize(css: &str) -> Result<Vec<Token>> {
    let bytes = css.as_bytes();
    let run_end = |start: usize, is_part: fn(u8) -> bool| {
        start + bytes[start..].iter().take_while(|byte| is_part(**byte)).count()
    };
    let mut tokens = Vec::new();
    let mut start = 0;
    while start < bytes.len() {
        let (kind, end) = match bytes[start] {
            byte if is_space(byte) => (TokenKind::Space, run_end(start, is_space)),
            byte if is_combinator(byte) => (TokenKind::Combinator, run_end(start, is_combinator)),
            b'*' => (TokenKind::Asterisk, start + 1),
            b'&' => (TokenKind::Ampersand, start + 1),
            b'!' => (TokenKind::Bang, start + 1),
            b',' => (TokenKind::Comma, start + 1),
            b'=' => (TokenKind::Equals, start + 1),
            b'$' => (TokenKind::Dollar, start + 1),
            b'^' => (TokenKind::Caret, start + 1),
            b'[' => (TokenKind::OpenSquare, start + 1),
            b']' => (TokenKind::CloseSquare, start + 1),
            b':' => (TokenKind::Colon, start + 1),
            b';' => (TokenKind::Semicolon, start + 1),
            b'(' => (TokenKind::OpenParenthesis, start + 1),
            b')' => (TokenKind::CloseParenthesis, start + 1),
            quote @ (b'\'' | b'"') => (TokenKind::Str, string_end(bytes, start, quote)?),
            b'/' if bytes.get(start + 1) == Some(&b'*') => match css[start + 2..].find("*/") {
                Some(length) => (TokenKind::Comment, start + 2 + length + 2),
                None => return rejected("Unclosed comment"),
            },
            b'/' => (TokenKind::Slash, start + 1),
            _ => (TokenKind::Word, word_end(bytes, start)),
        };
        tokens.push(Token { kind, start, end });
        start = end;
    }
    Ok(tokens)
}

/// The end of a string: after the next quote that an odd number of backslashes does not precede.
fn string_end(bytes: &[u8], start: usize, quote: u8) -> Result<usize> {
    let mut next = start;
    loop {
        let Some(offset) = bytes[next + 1..].iter().position(|byte| *byte == quote) else {
            return rejected("Unclosed quote");
        };
        next += 1 + offset;
        let backslashes = bytes[..next].iter().rev().take_while(|byte| **byte == b'\\').count();
        if backslashes % 2 == 0 {
            return Ok(next + 1);
        }
    }
}

/// `consumeWord`: the end of the word, up to a delimiter that is not escaped.
fn word_end(bytes: &[u8], start: usize) -> usize {
    let is_delimiter = |byte: u8| {
        is_space(byte)
            || is_combinator(byte)
            || matches!(
                byte,
                b'&' | b'*'
                    | b'!'
                    | b','
                    | b':'
                    | b';'
                    | b'('
                    | b')'
                    | b'['
                    | b']'
                    | b'\''
                    | b'"'
                    | b'='
                    | b'$'
                    | b'^'
                    | b'/'
            )
    };
    let mut next = start;
    while let Some(&byte) = bytes.get(next) {
        if is_delimiter(byte) {
            break;
        }
        next = if byte == b'\\' {
            escape_end(bytes, next)
        } else {
            next + 1
        };
    }
    next.min(bytes.len())
}

/// `consumeEscape`: the end of the escape that starts with the backslash at `start`. It may be past the end of the
/// text, for a backslash that ends it.
fn escape_end(bytes: &[u8], start: usize) -> usize {
    let after = start + 1;
    match bytes.get(after) {
        // Only the backslash: a white space of these kinds is not escaped
        Some(b'\t' | b'\n' | b'\r' | 0x0C) => after,
        Some(byte) if byte.is_ascii_hexdigit() => {
            let digits = bytes[after..]
                .iter()
                .take(6)
                .take_while(|byte| byte.is_ascii_hexdigit())
                .count();
            let end = after + digits;
            // A space ends an escape of fewer than six digits, and belongs to it
            if digits < 6 && bytes.get(end) == Some(&b' ') {
                end + 1
            } else {
                end
            }
        }
        _ => after + 1,
    }
}

/// `unesc`: the text with each escape replaced by the character it stands for.
fn unesc(text: &str) -> String {
    let mut unescaped = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(c) = rest.chars().next() {
        rest = &rest[c.len_utf8()..];
        if c != '\\' {
            unescaped.push(c);
            continue;
        }
        let digits = rest.bytes().take(6).take_while(u8::is_ascii_hexdigit).count();
        if digits > 0 {
            let code = u32::from_str_radix(&rest[..digits], 16).unwrap_or(0);
            // A surrogate, zero and what is out of the range of Unicode stand for U+FFFD
            let character = if code == 0 { None } else { char::from_u32(code) };
            unescaped.push(character.unwrap_or('\u{FFFD}'));
            rest = &rest[digits..];
            rest = rest
                .strip_prefix("\r\n")
                .or_else(|| rest.strip_prefix([' ', '\t', '\n', '\r', '\u{C}']))
                .unwrap_or(rest);
        } else if let Some(after) = rest.strip_prefix('\\') {
            unescaped.push('\\');
            rest = after;
        } else if rest.is_empty() {
            unescaped.push('\\');
        }
    }
    unescaped
}

// ============================================================
// Nodes
// ============================================================

/// White space before or after a node: `spaces`, and `raws.spaces` when it is written with a comment in it.
#[derive(Debug, Clone, Default)]
struct Space {
    text: String,
    raw: Option<String>,
}

impl Space {
    fn as_written(&self) -> &str {
        self.raw.as_deref().unwrap_or(&self.text)
    }
}

impl From<String> for Space {
    fn from(text: String) -> Self {
        Self { text, raw: None }
    }
}

/// What stands before the `|` of a type selector or of the name of an attribute.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Namespace {
    /// Nothing (`|a`).
    Empty,
    Named {
        name: String,
        written: String,
    },
}

impl Namespace {
    fn written(written: &str) -> Self {
        Self::Named {
            name: unesc(written),
            written: written.to_owned(),
        }
    }

    fn as_written(&self) -> &str {
        match self {
            Self::Empty => "",
            Self::Named { written, .. } => written,
        }
    }
}

#[derive(Debug, Clone)]
pub(crate) enum NodeKind {
    Tag(Option<Namespace>),
    Universal(Option<Namespace>),
    Id,
    Class,
    Attribute(Box<Attribute>),
    /// A pseudo-class or a pseudo-element, with the selectors in its parentheses; none without parentheses.
    Pseudo(Vec<Selector>),
    Combinator,
    Nesting,
    Comment,
    /// A string, a parenthesised text that follows nothing, or the white space of an empty selector.
    Str,
}

#[derive(Debug, Clone)]
pub(crate) struct Node {
    pub kind: NodeKind,
    /// The value with its escapes read. That of an attribute selector is in [`Attribute`].
    pub value: String,
    /// `raws.value`: the value as it is written, when it differs.
    raw_value: Option<String>,
    before: Space,
    after: Space,
}

impl Node {
    fn new(kind: NodeKind, value: impl Into<String>) -> Self {
        Self {
            kind,
            value: value.into(),
            raw_value: None,
            before: Space::default(),
            after: Space::default(),
        }
    }

    /// `unescapeProp(node, 'value')`.
    fn escaped(kind: NodeKind, written: &str) -> Self {
        let mut node = Self::new(kind, unesc(written));
        if written.contains('\\') {
            node.raw_value = Some(written.to_owned());
        }
        node
    }

    /// `appendToPropertyAndEscape('value', text, text)`.
    fn append(&mut self, text: &str) {
        if let NodeKind::Attribute(attribute) = &mut self.kind {
            attribute.append(text);
            return;
        }
        self.value.push_str(text);
        if let Some(raw) = &mut self.raw_value {
            raw.push_str(text);
        }
    }
}

impl fmt::Display for Node {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.before.as_written())?;
        let value = self.raw_value.as_ref().unwrap_or(&self.value);
        match &self.kind {
            NodeKind::Tag(Some(namespace)) | NodeKind::Universal(Some(namespace)) => {
                write!(f, "{}|{value}", namespace.as_written())?;
            }
            NodeKind::Id => write!(f, "#{value}")?,
            NodeKind::Class => write!(f, ".{value}")?,
            NodeKind::Attribute(attribute) => write!(f, "[{attribute}]")?,
            NodeKind::Pseudo(selectors) => {
                f.write_str(value)?;
                for (i, selector) in selectors.iter().enumerate() {
                    write!(f, "{}{selector}", if i == 0 { '(' } else { ',' })?;
                }
                if !selectors.is_empty() {
                    f.write_str(")")?;
                }
            }
            NodeKind::Tag(None)
            | NodeKind::Universal(None)
            | NodeKind::Combinator
            | NodeKind::Nesting
            | NodeKind::Comment
            | NodeKind::Str => f.write_str(value)?,
        }
        f.write_str(self.after.as_written())
    }
}

/// One selector of a list; empty for what is between two commas.
#[derive(Debug, Clone, Default)]
pub(crate) struct Selector {
    pub nodes: Vec<Node>,
}

impl fmt::Display for Selector {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.nodes.iter().try_for_each(|node| node.fmt(f))
    }
}

// ============================================================
// Attribute selectors
// ============================================================

/// A part of an attribute selector (the values of `lastAdded`), which the white space after it belongs to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Part {
    Namespace,
    Attribute,
    Operator,
    Value,
    /// The flag (`i`, `s`), named so for either.
    Insensitive,
}

#[derive(Debug, Clone, Default)]
struct PartSpaces {
    before: Option<String>,
    after: Option<String>,
    raw_before: Option<String>,
    raw_after: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct Attribute {
    pub namespace: Option<Namespace>,
    pub name: String,
    /// The operator as it is written, which is not always one of Selectors (`==`).
    pub operator: Option<String>,
    pub value: Option<String>,
    pub insensitive: bool,
    sensitive: bool,
    quote_mark: Option<char>,
    raw_name: Option<String>,
    raw_operator: Option<String>,
    raw_value: Option<String>,
    raw_insensitive_flag: Option<String>,
    raw_sensitive_flag: Option<String>,
    /// `raws` is there: the parser reads it at one place without a check.
    has_raws: bool,
    spaces: [PartSpaces; 5],
}

/// JavaScript `a || b` of two optional texts, where an empty one is falsy.
fn truthy(text: Option<&String>) -> Option<&String> {
    text.filter(|text| !text.is_empty())
}

impl Attribute {
    fn spaces_of(&mut self, part: Part) -> &mut PartSpaces {
        &mut self.spaces[part as usize]
    }

    /// The setter of `value` after the attribute is made, and what `appendToPropertyAndEscape` does to `raws`.
    fn append(&mut self, text: &str) {
        let value = self.value.take().unwrap_or_else(|| "undefined".to_owned());
        self.value = Some(unesc(&format!("{value}{text}")));
        self.quote_mark = None;
        if let Some(raw) = &mut self.raw_value {
            raw.push_str(text);
        }
    }

    fn write_part(&self, f: &mut fmt::Formatter<'_>, text: &str, part: Part, is_flag: bool) -> fmt::Result {
        let spaces = &self.spaces[part as usize];
        let written =
            |raw: &Option<String>, text: &Option<String>| raw.as_ref().or(text.as_ref()).cloned().unwrap_or_default();
        let mut before = written(&spaces.raw_before, &spaces.before);
        if is_flag
            && !text.is_empty()
            && self.quote_mark.is_none()
            && before.is_empty()
            && truthy(self.spaces[Part::Value as usize].after.as_ref()).is_none()
        {
            " ".clone_into(&mut before);
        }
        write!(f, "{before}{text}{}", written(&spaces.raw_after, &spaces.after))
    }
}

impl fmt::Display for Attribute {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let name = self.raw_name.as_ref().unwrap_or(&self.name);
        let qualified = match &self.namespace {
            Some(namespace) => format!("{}|{name}", namespace.as_written()),
            None => name.clone(),
        };
        self.write_part(f, &qualified, Part::Attribute, false)?;
        let (Some(operator), Some(value)) = (&self.operator, &self.value) else {
            return Ok(());
        };
        self.write_part(f, self.raw_operator.as_ref().unwrap_or(operator), Part::Operator, false)?;
        self.write_part(f, self.raw_value.as_ref().unwrap_or(value), Part::Value, false)?;
        let (raw_flag, flag) = if self.sensitive {
            (&self.raw_sensitive_flag, "s")
        } else {
            (&self.raw_insensitive_flag, if self.insensitive { "i" } else { "" })
        };
        self.write_part(f, raw_flag.as_deref().unwrap_or(flag), Part::Insensitive, true)
    }
}

/// The state of `Parser#attribute` while it reads what is between the brackets.
#[derive(Default)]
struct AttributeReader {
    /// `raws.attribute`, `raws.namespace` and the names are kept as they are written until the end.
    node: Attribute,
    /// The namespace as it is written; empty for a `|` with nothing before it (`namespace` is `true`).
    namespace: Option<String>,
    raw_namespace: Option<String>,
    space_before: String,
    comment_before: String,
    last_added: Option<Part>,
    space_after_meaningful_token: bool,
    namespace_spaces: Option<String>,
}

impl AttributeReader {
    fn raws(&mut self) -> &mut Attribute {
        self.node.has_raws = true;
        &mut self.node
    }

    fn has_name(&self) -> bool {
        !self.node.name.is_empty()
    }

    fn has_operator(&self) -> bool {
        self.node.operator.is_some()
    }

    fn set_operator(&mut self, operator: &str) {
        self.node.operator = Some(operator.to_owned());
        self.last_added = Some(Part::Operator);
    }

    /// Gives the white space and the comments read so far to the part that comes first.
    fn claim_spaces_before(&mut self, part: Part) {
        if !self.space_before.is_empty() {
            self.node.spaces_of(part).before = Some(std::mem::take(&mut self.space_before));
        }
        if !self.comment_before.is_empty() {
            let comment = std::mem::take(&mut self.comment_before);
            self.raws().spaces_of(part).raw_before = Some(comment);
        }
    }

    fn space(&mut self, content: &str) {
        self.space_after_meaningful_token = true;
        if let Some(spaces) = &mut self.namespace_spaces {
            spaces.push_str(content);
            return;
        }
        match self.last_added {
            Some(Part::Namespace) => {
                let written = self.written_namespace();
                self.node.has_raws = true;
                self.raw_namespace = Some(written + content);
            }
            Some(part) => {
                let spaces = self.node.spaces_of(part);
                spaces.after.get_or_insert_default().push_str(content);
                if let Some(raw) = spaces.raw_after.as_mut().filter(|raw| !raw.is_empty()) {
                    raw.push_str(content);
                }
            }
            None => {
                self.space_before.push_str(content);
                self.comment_before.push_str(content);
            }
        }
    }

    /// `raws.namespace || namespace`.
    fn written_namespace(&self) -> String {
        truthy(self.raw_namespace.as_ref())
            .cloned()
            .or_else(|| self.namespace.clone())
            .unwrap_or_default()
    }

    fn asterisk(&mut self, content: &str, has_next: bool) {
        let continues = self.last_added == Some(Part::Namespace) && !self.space_after_meaningful_token;
        if has_next && (self.namespace.is_none() || continues) {
            self.namespace.get_or_insert_default().push_str(content);
            if let Some(raw) = self.raw_namespace.as_mut().filter(|raw| !raw.is_empty()) {
                raw.push_str(content);
            }
            self.claim_spaces_before(Part::Attribute);
            self.last_added = Some(Part::Namespace);
        }
        self.space_after_meaningful_token = false;
    }

    /// A `|` that is not a part of an operator.
    fn separator(&mut self) {
        if self.has_operator() {
            return;
        }
        if self.namespace.is_none() && !self.has_name() {
            self.namespace = Some(String::new());
        }
        self.namespace_spaces = Some(String::new());
    }

    fn word(&mut self, content: &str, is_namespace: bool) -> Result<()> {
        let continues = |part| self.last_added == Some(part) && !self.space_after_meaningful_token;
        if is_namespace && !self.has_operator() && self.namespace.is_none() {
            self.namespace = Some(content.to_owned());
            self.last_added = Some(Part::Namespace);
        } else if !self.has_name() || continues(Part::Attribute) {
            self.claim_spaces_before(Part::Attribute);
            if let Some(spaces) = self.namespace_spaces.take().filter(|spaces| !spaces.is_empty()) {
                let name = truthy(self.node.raw_name.as_ref()).unwrap_or(&self.node.name);
                let written = spaces + name;
                self.raws().raw_name = Some(written);
            }
            self.node.name.push_str(content);
            if let Some(raw) = self.node.raw_name.as_mut().filter(|raw| !raw.is_empty()) {
                raw.push_str(content);
            }
            self.last_added = Some(Part::Attribute);
        } else if self.node.value.is_none() || (continues(Part::Value) && self.node.quote_mark.is_none()) {
            let unescaped = unesc(content);
            let value = self.node.value.take().unwrap_or_default();
            let raw = truthy(self.node.raw_value.as_ref()).cloned();
            self.node.quote_mark = None;
            if unescaped != content || raw.is_some() {
                self.raws().raw_value = Some(raw.unwrap_or_else(|| value.clone()) + content);
            }
            self.node.value = Some(value + &unescaped);
            self.last_added = Some(Part::Value);
        } else if self.node.quote_mark.is_some() || self.space_after_meaningful_token {
            self.flag(content);
        } else {
            self.last_added = Some(Part::Value);
            if !self.node.has_raws {
                return Err(SyntaxError::Defect);
            }
            self.node.value.get_or_insert_default().push_str(content);
            if let Some(raw) = self.node.raw_value.as_mut().filter(|raw| !raw.is_empty()) {
                raw.push_str(content);
            }
        }
        self.space_after_meaningful_token = false;
        Ok(())
    }

    fn flag(&mut self, content: &str) {
        self.node.insensitive = matches!(content, "i" | "I");
        self.node.sensitive = matches!(content, "s" | "S");
        if self.node.sensitive {
            if content == "S" {
                self.raws().raw_sensitive_flag = Some(content.to_owned());
            }
        } else if content != "i" {
            self.raws().raw_insensitive_flag = Some(content.to_owned());
        }
        self.last_added = Some(Part::Insensitive);
        self.claim_spaces_before(Part::Insensitive);
    }

    fn string(&mut self, content: &str) -> Result<()> {
        if !self.has_name() || !self.has_operator() {
            return rejected("Expected an attribute followed by an operator preceding the string.");
        }
        self.node.quote_mark = content.chars().next();
        self.node.value = Some(unesc(&content[1..content.len() - 1]));
        self.last_added = Some(Part::Value);
        self.raws().raw_value = Some(content.to_owned());
        self.space_after_meaningful_token = false;
        Ok(())
    }

    fn equals(&mut self, content: &str) -> Result<()> {
        if !self.has_name() {
            return rejected(format!("Expected an attribute, found \"{content}\" instead."));
        }
        if truthy(self.node.value.as_ref()).is_some() {
            return rejected("Unexpected \"=\" found; an operator was already defined.");
        }
        self.node.operator.get_or_insert_default().push_str(content);
        self.last_added = Some(Part::Operator);
        self.space_after_meaningful_token = false;
        Ok(())
    }

    /// Returns whether the `$` is a part of the value or of the name, and not of an operator.
    fn dollar(&mut self, is_operator: bool) -> bool {
        if self.last_added == Some(Part::Value) {
            self.node.value.get_or_insert_default().push('$');
            if let Some(raw) = self.node.raw_value.as_mut().filter(|raw| !raw.is_empty()) {
                raw.push('$');
            }
            return true;
        }
        if self.last_added == Some(Part::Attribute) && inside_interpolation(&self.node.name) && !is_operator {
            self.node.name.push('$');
            if let Some(raw) = self.node.raw_name.as_mut().filter(|raw| !raw.is_empty()) {
                raw.push('$');
            }
            self.space_after_meaningful_token = false;
            return true;
        }
        false
    }

    fn comment(&mut self, content: &str, is_space_next: bool) {
        let Some(part) = self.last_added else {
            self.comment_before.push_str(content);
            return;
        };
        self.node.has_raws = true;
        if self.space_after_meaningful_token || is_space_next || part == Part::Insensitive {
            let spaces = self.node.spaces_of(part);
            let written = truthy(spaces.raw_after.as_ref())
                .or(spaces.after.as_ref())
                .cloned()
                .unwrap_or_default();
            spaces.raw_after = Some(written + content);
            return;
        }
        let (raw, text) = match part {
            Part::Namespace => (&mut self.raw_namespace, self.namespace.as_ref()),
            Part::Attribute => (&mut self.node.raw_name, Some(&self.node.name)),
            Part::Operator => (&mut self.node.raw_operator, self.node.operator.as_ref()),
            Part::Value | Part::Insensitive => (&mut self.node.raw_value, self.node.value.as_ref()),
        };
        let written = truthy(raw.as_ref()).or(text).cloned().unwrap_or_default();
        *raw = Some(written + content);
    }

    fn finish(mut self) -> Result<Attribute> {
        if !self.has_name() {
            return expected("attribute");
        }
        if self.node.name.contains('\\') {
            let written = std::mem::take(&mut self.node.name);
            self.node.name = unesc(&written);
            self.node.raw_name.get_or_insert(written);
        }
        self.node.namespace = self.namespace.map(|name| {
            if name.is_empty() {
                return Namespace::Empty;
            }
            Namespace::Named {
                written: truthy(self.raw_namespace.as_ref()).unwrap_or(&name).clone(),
                name: unesc(&name),
            }
        });
        Ok(self.node)
    }
}

/// Whether a preprocessor interpolation (`#{`, `@{`) is open at the end of the text.
fn inside_interpolation(text: &str) -> bool {
    text.rfind('{')
        .is_some_and(|open| text[..open].ends_with(['#', '@']) && !text[open..].contains('}'))
}

// ============================================================
// Parser
// ============================================================

/// `MAX_NESTING_DEPTH`: of the parentheses of pseudo-classes, so that a selector cannot overflow the call stack.
const MAX_NESTING_DEPTH: usize = 256;

struct Parser<'a> {
    css: &'a str,
    tokens: Vec<Token>,
    position: usize,
    nesting_depth: usize,
    /// A pseudo-class stands deeper than the `toString()` of the tree goes, which is made after the parse.
    is_too_deep: bool,
    /// `this.spaces`: the white space that the next node takes.
    spaces: String,
    /// The selectors read so far of the text and of each parenthesis that is open. The last one of the last list is
    /// the one that is read (`this.current`).
    lists: Vec<Vec<Selector>>,
}

/// The selectors of a list, at least one.
pub(crate) fn parse(css: &str) -> Result<Vec<Selector>> {
    let mut parser = Parser {
        css,
        tokens: tokenize(css)?,
        position: 0,
        nesting_depth: 0,
        is_too_deep: false,
        spaces: String::new(),
        lists: vec![vec![Selector::default()]],
    };
    while parser.position < parser.tokens.len() {
        parser.parse(true)?;
    }
    parser.flush_pending_spaces();
    if parser.is_too_deep {
        return rejected(format!(
            "Cannot serialize selector: nesting depth exceeds the maximum of {MAX_NESTING_DEPTH}."
        ));
    }
    Ok(parser.lists.pop().unwrap_or_default())
}

impl<'a> Parser<'a> {
    fn kind_at(&self, position: usize) -> Option<TokenKind> {
        self.tokens.get(position).map(|token| token.kind)
    }

    fn current_kind(&self) -> Option<TokenKind> {
        self.kind_at(self.position)
    }

    fn next_kind(&self) -> Option<TokenKind> {
        self.kind_at(self.position + 1)
    }

    fn previous_kind(&self) -> Option<TokenKind> {
        self.kind_at(self.position.checked_sub(1)?)
    }

    fn content_at(&self, position: usize) -> &'a str {
        self.tokens
            .get(position)
            .map_or("", |token| &self.css[token.start..token.end])
    }

    fn content(&self) -> &'a str {
        self.content_at(self.position)
    }

    /// The nodes of the selector that is read.
    fn nodes(&mut self) -> &mut Vec<Node> {
        if self.lists.is_empty() {
            self.lists.push(Vec::new());
        }
        let innermost = self.lists.len() - 1;
        let selectors = &mut self.lists[innermost];
        if selectors.is_empty() {
            selectors.push(Selector::default());
        }
        let last = selectors.len() - 1;
        &mut selectors[last].nodes
    }

    fn new_node(&mut self, mut node: Node) {
        if !self.spaces.is_empty() {
            node.before.text = std::mem::take(&mut self.spaces);
        }
        self.nodes().push(node);
    }

    fn unexpected<T>(&self) -> Result<T> {
        rejected(format!(
            "Unexpected '{}'. Escaping special characters with \\ may help.",
            self.content()
        ))
    }

    fn parse(&mut self, throw_on_parenthesis: bool) -> Result<()> {
        let Some(kind) = self.current_kind() else {
            return Err(SyntaxError::Defect);
        };
        match kind {
            TokenKind::Space => self.space(),
            TokenKind::Comment => {
                self.single(NodeKind::Comment);
                Ok(())
            }
            TokenKind::OpenParenthesis => self.parentheses(),
            TokenKind::CloseParenthesis if throw_on_parenthesis => expected("opening parenthesis"),
            TokenKind::CloseParenthesis => Ok(()),
            TokenKind::OpenSquare => self.attribute(),
            TokenKind::Dollar | TokenKind::Caret | TokenKind::Equals | TokenKind::Word => self.word(None),
            TokenKind::Colon => self.pseudo(),
            TokenKind::Comma => {
                self.comma();
                Ok(())
            }
            TokenKind::Asterisk => self.universal(None),
            TokenKind::Ampersand => {
                self.nesting();
                Ok(())
            }
            TokenKind::Slash | TokenKind::Combinator => self.combinator(),
            TokenKind::Str => {
                self.single(NodeKind::Str);
                Ok(())
            }
            TokenKind::CloseSquare => expected("opening square bracket"),
            TokenKind::Semicolon => rejected("Expected a backslash preceding the semicolon."),
            TokenKind::Bang => self.unexpected(),
        }
    }

    /// A node that is one token.
    fn single(&mut self, kind: NodeKind) {
        self.new_node(Node::new(kind, self.content()));
        self.position += 1;
    }

    fn space(&mut self) -> Result<()> {
        let is_first = matches!(
            self.previous_kind(),
            None | Some(TokenKind::Comma | TokenKind::OpenParenthesis)
        );
        if is_first || self.nodes().iter().all(|node| matches!(node.kind, NodeKind::Comment)) {
            self.content().clone_into(&mut self.spaces);
            self.position += 1;
            return Ok(());
        }
        if matches!(
            self.next_kind(),
            None | Some(TokenKind::Comma | TokenKind::CloseParenthesis)
        ) {
            let content = self.content();
            if let Some(last) = self.nodes().last_mut() {
                content.clone_into(&mut last.after.text);
            }
            self.position += 1;
            return Ok(());
        }
        self.combinator()
    }

    /// `locateNextMeaningfulToken`: the next token from the current one on that is not a white space or a comment.
    fn next_meaningful_token(&self) -> Option<usize> {
        (self.position..self.tokens.len())
            .find(|&position| !matches!(self.tokens[position].kind, TokenKind::Space | TokenKind::Comment))
    }

    /// `parseWhitespaceEquivalentTokens`: the comments up to `stop`, with the white space around them, or one empty
    /// string when there is only white space.
    fn whitespace_nodes(&mut self, stop: usize) -> Vec<Node> {
        let mut nodes: Vec<Node> = Vec::new();
        let mut space = String::new();
        while self.position < stop {
            let content = self.content();
            if self.current_kind() == Some(TokenKind::Comment) {
                let mut comment = Node::new(NodeKind::Comment, content);
                comment.before.text = std::mem::take(&mut space);
                nodes.push(comment);
            } else {
                space.push_str(content);
            }
            self.position += 1;
        }
        if !space.is_empty() {
            if let Some(comment) = nodes.last_mut() {
                comment.after.text = space;
            } else {
                let mut string = Node::new(NodeKind::Str, "");
                string.before.text = space;
                nodes.push(string);
            }
        }
        nodes
    }

    fn is_named_combinator(&self) -> bool {
        let kinds = [0, 1, 2].map(|offset| self.kind_at(self.position + offset));
        kinds == [TokenKind::Slash, TokenKind::Word, TokenKind::Slash].map(Some)
    }

    fn combinator(&mut self) -> Result<()> {
        if self.content() == "|" {
            return self.namespace();
        }
        let next = self.next_meaningful_token();
        let Some(next) = next.filter(|&position| {
            !matches!(
                self.tokens[position].kind,
                TokenKind::Comma | TokenKind::CloseParenthesis
            )
        }) else {
            // White space at the end of a selector, not a combinator
            let nodes = self.whitespace_nodes(next.unwrap_or(self.tokens.len()));
            let written = join_whitespace(&nodes);
            if let Some(last) = self.nodes().last_mut() {
                if let Some(raw) = &written.raw {
                    last.after.raw = Some(last.after.as_written().to_owned() + raw);
                }
                last.after.text.push_str(&written.text);
            } else {
                for node in nodes {
                    self.new_node(node);
                }
            }
            return Ok(());
        };
        let before = (next > self.position).then(|| {
            let nodes = self.whitespace_nodes(next);
            join_whitespace(&nodes)
        });
        let mut node = if self.is_named_combinator() {
            let written = self.content_at(self.position + 1);
            let name = unesc(written).to_lowercase();
            let mut node = Node::new(NodeKind::Combinator, format!("/{name}/"));
            if name != written {
                node.raw_value = Some(format!("/{written}/"));
            }
            self.position += 3;
            node.before = before.unwrap_or_default();
            node
        } else if self.current_kind() == Some(TokenKind::Combinator) {
            let mut node = Node::new(NodeKind::Combinator, self.content());
            self.position += 1;
            node.before = before.unwrap_or_default();
            node
        } else if let Some(space) = before {
            descendant_combinator(space)
        } else {
            return self.unexpected();
        };
        if self.current_kind() == Some(TokenKind::Space) {
            self.content().clone_into(&mut node.after.text);
            self.position += 1;
        }
        self.new_node(node);
        Ok(())
    }

    /// `flushPendingSpaces`: the white space of a selector that ends before a node takes it.
    fn flush_pending_spaces(&mut self) {
        if self.spaces.is_empty() {
            return;
        }
        let spaces = std::mem::take(&mut self.spaces);
        if let Some(last) = self.nodes().last_mut() {
            last.after.text.push_str(&spaces);
            return;
        }
        let mut node = Node::new(NodeKind::Str, "");
        node.before = Space::from(spaces);
        self.new_node(node);
    }

    fn comma(&mut self) {
        self.flush_pending_spaces();
        if self.position + 1 < self.tokens.len()
            && let Some(list) = self.lists.last_mut()
        {
            list.push(Selector::default());
        }
        self.position += 1;
    }

    fn namespace(&mut self) -> Result<()> {
        let namespace = match self.previous_kind() {
            Some(TokenKind::Word | TokenKind::Asterisk | TokenKind::Ampersand) => {
                Namespace::written(self.content_at(self.position - 1))
            }
            _ => Namespace::Empty,
        };
        match self.next_kind() {
            Some(TokenKind::Word) => {
                self.position += 1;
                self.word(Some(namespace))
            }
            Some(TokenKind::Asterisk) => {
                self.position += 1;
                self.universal(Some(namespace))
            }
            _ => rejected("Unexpected '|'."),
        }
    }

    fn nesting(&mut self) {
        if self.content_at(self.position + 1) == "|" {
            self.position += 1;
            return;
        }
        self.single(NodeKind::Nesting);
    }

    /// Counts a parenthesis; returns how many are open.
    fn balance(&self, unbalanced: usize) -> usize {
        match self.current_kind() {
            Some(TokenKind::OpenParenthesis) => unbalanced + 1,
            Some(TokenKind::CloseParenthesis) => unbalanced - 1,
            _ => unbalanced,
        }
    }

    fn parentheses(&mut self) -> Result<()> {
        self.position += 1;
        let is_argument = self
            .nodes()
            .last()
            .is_some_and(|node| matches!(node.kind, NodeKind::Pseudo(_)));
        let is_closed = if is_argument {
            self.pseudo_argument()?
        } else {
            self.parenthesised_text()?
        };
        if is_closed {
            Ok(())
        } else {
            expected("closing parenthesis")
        }
    }

    /// The selectors in the parentheses of a pseudo-class. Returns whether the parenthesis is closed.
    fn pseudo_argument(&mut self) -> Result<bool> {
        if self.position >= self.tokens.len() {
            return Err(SyntaxError::Defect);
        }
        self.lists.push(vec![Selector::default()]);
        self.nesting_depth += 1;
        if self.nesting_depth > MAX_NESTING_DEPTH {
            return rejected(format!(
                "Cannot parse selector: nesting depth exceeds the maximum of {MAX_NESTING_DEPTH}."
            ));
        }
        let mut unbalanced = 1;
        while self.position < self.tokens.len() && unbalanced > 0 {
            // A nested parenthesis is read with its closing one by `parse`, and counted here again: the closing one of
            // this argument, which `parse` leaves, then stands for as many as are counted
            unbalanced = self.balance(unbalanced);
            if unbalanced > 0 {
                self.parse(false)?;
            } else {
                self.flush_pending_spaces();
                self.position += 1;
            }
        }
        self.nesting_depth -= 1;
        let argument = self.lists.pop().unwrap_or_default();
        if let Some(Node {
            kind: NodeKind::Pseudo(selectors),
            ..
        }) = self.nodes().last_mut()
        {
            selectors.extend(argument);
        }
        Ok(unbalanced == 0)
    }

    /// Parentheses that follow no pseudo-class: a text that is added to the value of the node before them. Returns
    /// whether they are closed.
    fn parenthesised_text(&mut self) -> Result<bool> {
        if self.position >= self.tokens.len() && self.nodes().is_empty() {
            return Err(SyntaxError::Defect);
        }
        let mut text = "(".to_owned();
        let mut unbalanced = 1;
        loop {
            while self.position < self.tokens.len() && unbalanced > 0 {
                unbalanced = self.balance(unbalanced);
                text.push_str(self.content());
                self.position += 1;
            }
            let has_last = !self.nodes().is_empty();
            if unbalanced > 0 || !has_last || self.current_kind() != Some(TokenKind::OpenParenthesis) {
                break;
            }
            text.push('(');
            unbalanced = 1;
            self.position += 1;
        }
        if let Some(last) = self.nodes().last_mut() {
            last.append(&text);
        } else {
            self.new_node(Node::new(NodeKind::Str, text));
        }
        Ok(unbalanced == 0)
    }

    fn pseudo(&mut self) -> Result<()> {
        let mut colons = String::new();
        while self.current_kind() == Some(TokenKind::Colon) {
            colons.push(':');
            self.position += 1;
        }
        if self.current_kind() != Some(TokenKind::Word) {
            return expected("pseudo-class or pseudo-element");
        }
        self.is_too_deep |= self.nesting_depth >= MAX_NESTING_DEPTH;
        self.split_word(None, Some(&colons))
    }

    fn universal(&mut self, namespace: Option<Namespace>) -> Result<()> {
        if self.content_at(self.position + 1) == "|" {
            self.position += 1;
            return self.namespace();
        }
        self.single(NodeKind::Universal(namespace));
        Ok(())
    }

    fn word(&mut self, namespace: Option<Namespace>) -> Result<()> {
        if self.content_at(self.position + 1) == "|" {
            self.position += 1;
            return self.namespace();
        }
        self.split_word(namespace, None)
    }

    /// Reads a word as a type selector, classes and ids; the first piece is the name of a pseudo-class when `colons`
    /// stand before it.
    fn split_word(&mut self, mut namespace: Option<Namespace>, colons: Option<&str>) -> Result<()> {
        let mut word = self.content().to_owned();
        while matches!(
            self.next_kind(),
            Some(TokenKind::Dollar | TokenKind::Caret | TokenKind::Equals | TokenKind::Word)
        ) {
            self.position += 1;
            let current = self.content();
            word.push_str(current);
            if current.ends_with('\\') && self.next_kind() == Some(TokenKind::Space) {
                word.push_str(self.content_at(self.position + 1));
                self.position += 1;
            }
        }
        let starts = piece_starts(&word);
        for (i, &start) in starts.iter().enumerate() {
            let end = starts.get(i + 1).copied().unwrap_or(word.len());
            let piece = &word[start..end];
            if let Some(colons) = colons.filter(|_| i == 0) {
                self.new_node(Node::new(NodeKind::Pseudo(Vec::new()), format!("{colons}{piece}")));
                if starts.len() > 1 && self.next_kind() == Some(TokenKind::OpenParenthesis) {
                    return rejected("Misplaced parenthesis.");
                }
                continue;
            }
            // The namespace is that of the first piece only, and a class and an id have none
            let namespace = namespace.take();
            let node = match piece.as_bytes().first() {
                Some(b'.') if !is_keyframe_percentage(&word) => Node::escaped(NodeKind::Class, &piece[1..]),
                Some(b'#') if !piece.starts_with("#{") => Node::escaped(NodeKind::Id, &piece[1..]),
                _ => Node::escaped(NodeKind::Tag(namespace), piece),
            };
            self.new_node(node);
        }
        self.position += 1;
        Ok(())
    }

    fn attribute(&mut self) -> Result<()> {
        self.position += 1;
        let start = self.position;
        while self.current_kind().is_some_and(|kind| kind != TokenKind::CloseSquare) {
            self.position += 1;
        }
        let end = self.position;
        if end == self.tokens.len() {
            return expected("closing square bracket");
        }
        if end - start == 1 && self.kind_at(start) != Some(TokenKind::Word) {
            return expected("attribute");
        }
        let mut reader = AttributeReader::default();
        for position in start..end {
            let content = self.content_at(position);
            let next = (position + 1 < end).then(|| self.tokens[position + 1].kind);
            let is_operator = next == Some(TokenKind::Equals);
            match self.tokens[position].kind {
                TokenKind::Space => reader.space(content),
                TokenKind::Asterisk if is_operator => {
                    reader.set_operator(content);
                    reader.space_after_meaningful_token = false;
                }
                TokenKind::Asterisk => reader.asterisk(content, next.is_some()),
                TokenKind::Dollar if reader.dollar(is_operator) => {}
                TokenKind::Dollar | TokenKind::Caret => {
                    if is_operator {
                        reader.set_operator(content);
                    }
                    reader.space_after_meaningful_token = false;
                }
                TokenKind::Combinator => {
                    if is_operator && matches!(content, "~" | "|") {
                        reader.set_operator(content);
                    } else if content == "|" {
                        reader.separator();
                    }
                    reader.space_after_meaningful_token = false;
                }
                TokenKind::Word => reader.word(content, self.namespace_separator_follows(position + 1, end))?,
                TokenKind::Str => reader.string(content)?,
                TokenKind::Equals => reader.equals(content)?,
                TokenKind::Comment => reader.comment(content, next == Some(TokenKind::Space)),
                _ => return rejected(format!("Unexpected \"{content}\" found.")),
            }
        }
        let attribute = reader.finish()?;
        self.new_node(Node::new(NodeKind::Attribute(Box::new(attribute)), ""));
        self.position += 1;
        Ok(())
    }

    /// Whether a `|` that separates a namespace from a name comes next in the attribute selector that ends at `end`.
    fn namespace_separator_follows(&self, position: usize, end: usize) -> bool {
        let skip_space = |mut position: usize| {
            while position < end && self.kind_at(position) == Some(TokenKind::Space) {
                position += 1;
            }
            position
        };
        let separator = skip_space(position);
        separator < end
            && self.content_at(separator) == "|"
            && !(separator + 1 < end && self.kind_at(separator + 1) == Some(TokenKind::Equals))
            && skip_space(separator + 1) < end
    }
}

/// Where the pieces of a word start: at its start, and at each `.` and `#` that is not escaped.
fn piece_starts(word: &str) -> Vec<usize> {
    let bytes = word.as_bytes();
    let has_classes = !is_keyframe_percentage(word);
    let mut starts = vec![0];
    let mut backslashes = 0;
    for (i, &byte) in bytes.iter().enumerate() {
        let is_escaped = backslashes % 2 == 1;
        let is_start = match byte {
            b'.' => has_classes,
            b'#' => bytes.get(i + 1) != Some(&b'{'),
            _ => false,
        };
        if is_start && !is_escaped && i > 0 {
            starts.push(i);
        }
        backslashes = if byte == b'\\' { backslashes + 1 } else { 0 };
    }
    starts
}

/// `/^\d+\.\d+%$/`: a percentage of `@keyframes`, whose dot starts no class.
fn is_keyframe_percentage(word: &str) -> bool {
    let is_digits = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    word.strip_suffix('%')
        .and_then(|number| number.split_once('.'))
        .is_some_and(|(integer, fraction)| is_digits(integer) && is_digits(fraction))
}

/// `convertWhitespaceNodesToSpace`: the white space of the nodes, and what is written, with the comments, when it
/// differs.
fn join_whitespace(nodes: &[Node]) -> Space {
    let mut text = String::new();
    let mut raw = String::new();
    for node in nodes {
        text.push_str(&node.before.text);
        text.push_str(&node.after.text);
        raw.push_str(&node.before.text);
        raw.push_str(&node.value);
        raw.push_str(&node.after.text);
    }
    let raw = (raw != text).then_some(raw);
    Space { text, raw }
}

/// The descendant combinator that `space` stands for. Its value is one space, and the rest of the white space is around
/// it.
fn descendant_combinator(space: Space) -> Node {
    let Space { text, raw } = space;
    let raw = raw.unwrap_or_else(|| text.clone());
    let mut node = Node::new(NodeKind::Combinator, " ");
    if let (Some(text), Some(raw)) = (text.strip_suffix(' '), raw.strip_suffix(' ')) {
        node.before = Space {
            text: text.to_owned(),
            raw: Some(raw.to_owned()),
        };
    } else if let (Some(text), Some(raw)) = (text.strip_prefix(' '), raw.strip_prefix(' ')) {
        node.after = Space {
            text: text.to_owned(),
            raw: Some(raw.to_owned()),
        };
    } else {
        node.raw_value = Some(raw);
    }
    node
}

#[cfg(test)]
mod tests;
