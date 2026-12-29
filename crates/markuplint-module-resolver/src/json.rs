//! Reads `package.json` and `tsconfig.json`.
//!
//! What is JSON is read here. Whatever else a `tsconfig.json` may have (comments, a comma at the end, text that is not JSON at
//! all) is JavaScript to the TypeScript compiler, which has two kinds of errors for it: one of the syntax, and one for a value
//! that JSON does not have. Which kind it is decides what becomes of the file, so a parser of JavaScript reads it here as well.

use markuplint_js_analysis::stack_for;
use markuplint_jsx_parser::with_stack_of;
use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrayExpressionElement, Expression, ObjectExpression, ObjectPropertyKind, PropertyKey, Statement, UnaryOperator,
};
use oxc_parser::Parser;
use oxc_span::{GetSpan, SourceType};

/// No file that is meant nests as deep. A deeper one is a broken one, so that nothing that walks a value has to care.
const DEEPEST: usize = 1000;

#[derive(Debug, Clone, PartialEq)]
pub enum Json {
    /// The value of something that JSON does not have.
    Undefined,
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<Json>),
    Object(Object),
}

/// The properties as they are written: one that is written twice is there twice.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Object(pub Vec<(String, Json)>);

impl Object {
    /// The last one of the name counts.
    pub fn get(&self, name: &str) -> Option<&Json> {
        self.0.iter().rev().find(|(key, _)| key == name).map(|(_, value)| value)
    }

    /// Each name once, in the order in which JavaScript gives them: first those that are an index of an array.
    pub fn keys(&self) -> Vec<&str> {
        let mut keys: Vec<&str> = Vec::new();
        for (key, _) in &self.0 {
            if !keys.contains(&key.as_str()) {
                keys.push(key);
            }
        }
        keys.sort_by_key(|key| index_of_array(key).map_or(u64::MAX, u64::from));
        keys
    }
}

fn index_of_array(key: &str) -> Option<u32> {
    let is_plain = key == "0" || (!key.starts_with(['0', '+']) && !key.is_empty());
    key.parse::<u32>().ok().filter(|index| is_plain && *index != u32::MAX)
}

impl Json {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Self::String(text) => Some(text),
            _ => None,
        }
    }

    pub fn as_object(&self) -> Option<&Object> {
        match self {
            Self::Object(object) => Some(object),
            _ => None,
        }
    }

    /// Whether JavaScript takes it for true.
    pub fn is_truthy(&self) -> bool {
        match self {
            Self::Undefined | Self::Null => false,
            Self::Bool(value) => *value,
            Self::Number(value) => *value != 0.0 && !value.is_nan(),
            Self::String(text) => !text.is_empty(),
            Self::Array(_) | Self::Object(_) => true,
        }
    }

    pub fn is_nullish(&self) -> bool {
        matches!(self, Self::Undefined | Self::Null)
    }

    /// The texts of what should be an array of them. One that is a text by mistake is an array of its letters to the compiler.
    pub fn texts(&self) -> Vec<String> {
        match self {
            Self::Array(items) => items.iter().filter_map(Self::as_str).map(ToOwned::to_owned).collect(),
            Self::String(text) => text.chars().map(String::from).collect(),
            _ => Vec::new(),
        }
    }
}

/// A config file that has been read.
#[derive(Debug)]
pub struct Read {
    pub value: Object,
    /// Whether it has something in it that JSON does not have, or is not an object.
    pub has_wrong_value: bool,
}

/// Reads a config file. Nothing for one with an error of the syntax.
pub fn read_config(text: &str) -> Option<Read> {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    match read_strict(text) {
        Some(value) => Some(of_root(value, false)),
        None => with_stack_of(stack_for(text.len()), || read_loose(text)),
    }
}

/// Reads a `package.json`. What cannot be read is an empty one.
pub fn read_package(text: &str) -> Object {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    match read_strict(text) {
        Some(Json::Object(object)) => object,
        Some(_) => Object::default(),
        None => read_config(text)
            .filter(|read| !read.has_wrong_value)
            .map_or_else(Object::default, |read| read.value),
    }
}

/// The compiler takes the first object of an array for the config, though it has an error for that.
fn of_root(value: Json, has_wrong_value: bool) -> Read {
    let first_object = |items: Vec<Json>| items.into_iter().find(|item| matches!(item, Json::Object(_)));
    let (value, is_object) = match value {
        Json::Array(items) => (first_object(items), false),
        value => {
            let is_object = matches!(value, Json::Object(_));
            (Some(value), is_object)
        }
    };
    Read {
        value: match value {
            Some(Json::Object(object)) => object,
            _ => Object::default(),
        },
        has_wrong_value: has_wrong_value || !is_object,
    }
}

fn read_loose(text: &str) -> Option<Read> {
    // The line break ends a comment that the text ends with
    let source = format!("({text}\n)");
    let allocator = Allocator::default();
    let parsed = Parser::new(&allocator, &source, SourceType::mjs()).parse();
    let is_whole = |expression: &Expression| expression.span().end as usize == source.len();
    let is_broken = parsed.fatal_error || !parsed.diagnostics.is_empty() || !parsed.program.directives.is_empty();
    match parsed.program.body.as_slice() {
        [Statement::ExpressionStatement(statement)] if !is_broken => match &statement.expression {
            Expression::ParenthesizedExpression(whole) if is_whole(&statement.expression) => {
                let mut loose = Loose { has_wrong_value: false };
                let is_root = match &whole.expression {
                    Expression::UnaryExpression(unary) => {
                        unary.operator == UnaryOperator::UnaryNegation
                            && matches!(unary.argument, Expression::NumericLiteral(_))
                    }
                    Expression::ObjectExpression(_)
                    | Expression::ArrayExpression(_)
                    | Expression::BooleanLiteral(_)
                    | Expression::NullLiteral(_)
                    | Expression::NumericLiteral(_)
                    | Expression::StringLiteral(_) => true,
                    _ => false,
                };
                if !is_root {
                    return None;
                }
                let value = loose.value(&whole.expression, &source, 0)?;
                Some(of_root(value, loose.has_wrong_value))
            }
            _ => None,
        },
        _ if has_no_code(text) => Some(Read {
            value: Object::default(),
            has_wrong_value: false,
        }),
        _ => None,
    }
}

/// Whether there is nothing but spaces and comments.
fn has_no_code(text: &str) -> bool {
    let allocator = Allocator::default();
    let parsed = Parser::new(&allocator, text, SourceType::mjs()).parse();
    !parsed.fatal_error
        && parsed.diagnostics.is_empty()
        && parsed.program.body.is_empty()
        && parsed.program.directives.is_empty()
        && parsed.program.hashbang.is_none()
}

struct Loose {
    has_wrong_value: bool,
}

impl Loose {
    fn wrong(&mut self) -> Json {
        self.has_wrong_value = true;
        Json::Undefined
    }

    fn value(&mut self, expression: &Expression, source: &str, depth: usize) -> Option<Json> {
        if depth > DEEPEST {
            return None;
        }
        Some(match expression {
            Expression::BooleanLiteral(literal) => Json::Bool(literal.value),
            Expression::NullLiteral(_) => Json::Null,
            Expression::NumericLiteral(literal) => Json::Number(literal.value),
            Expression::StringLiteral(literal) => {
                self.check_quotes(literal.span.start, source);
                Json::String(literal.value.display().to_string())
            }
            Expression::UnaryExpression(unary) => match &unary.argument {
                Expression::NumericLiteral(literal) if unary.operator == UnaryOperator::UnaryNegation => {
                    Json::Number(-literal.value)
                }
                _ => self.wrong(),
            },
            Expression::ArrayExpression(array) => {
                let mut items = Vec::new();
                for element in &array.elements {
                    let item = match element {
                        ArrayExpressionElement::SpreadElement(_) | ArrayExpressionElement::Elision(_) => self.wrong(),
                        element => self.value(element.to_expression(), source, depth + 1)?,
                    };
                    if item != Json::Undefined {
                        items.push(item);
                    }
                }
                Json::Array(items)
            }
            Expression::ObjectExpression(object) => Json::Object(self.object(object, source, depth)?),
            _ => self.wrong(),
        })
    }

    fn object(&mut self, object: &ObjectExpression, source: &str, depth: usize) -> Option<Object> {
        let mut properties = Vec::new();
        for property in &object.properties {
            let ObjectPropertyKind::ObjectProperty(property) = property else {
                self.wrong();
                continue;
            };
            if property.shorthand {
                self.wrong();
                continue;
            }
            let name = match &property.key {
                PropertyKey::StaticStringLiteral(literal) => {
                    self.check_quotes(literal.span.start, source);
                    Some(literal.value.display().to_string())
                }
                PropertyKey::StringLiteral(literal) => {
                    self.wrong();
                    Some(literal.value.display().to_string())
                }
                PropertyKey::StaticIdentifier(identifier) => {
                    self.wrong();
                    Some(identifier.name.to_string())
                }
                PropertyKey::StaticNumericLiteral(literal) | PropertyKey::NumericLiteral(literal) => {
                    self.wrong();
                    Some(literal.value.to_string())
                }
                _ => {
                    self.wrong();
                    None
                }
            };
            let value = self.value(&property.value, source, depth + 1)?;
            if let Some(name) = name {
                properties.push((name, value));
            }
        }
        Some(Object(properties))
    }

    fn check_quotes(&mut self, start: u32, source: &str) {
        self.has_wrong_value |= source.as_bytes().get(start as usize) != Some(&b'"');
    }
}

/// Reads what is JSON to the letter.
fn read_strict(text: &str) -> Option<Json> {
    let mut strict = Strict { text, at: 0 };
    let value = strict.value(0)?;
    strict.skip_spaces();
    (strict.at == text.len()).then_some(value)
}

struct Strict<'a> {
    text: &'a str,
    at: usize,
}

impl Strict<'_> {
    fn peek(&self) -> Option<u8> {
        self.text.as_bytes().get(self.at).copied()
    }

    fn skip_spaces(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\t' | b'\n' | b'\r')) {
            self.at += 1;
        }
    }

    fn skip(&mut self, text: &str) -> Option<()> {
        self.text[self.at..].starts_with(text).then(|| self.at += text.len())
    }

    fn value(&mut self, depth: usize) -> Option<Json> {
        if depth > DEEPEST {
            return None;
        }
        self.skip_spaces();
        match self.peek()? {
            b'n' => self.skip("null").map(|()| Json::Null),
            b't' => self.skip("true").map(|()| Json::Bool(true)),
            b'f' => self.skip("false").map(|()| Json::Bool(false)),
            b'"' => self.string().map(Json::String),
            b'[' => {
                let mut items = Vec::new();
                self.list(b']', |this| {
                    items.push(this.value(depth + 1)?);
                    Some(())
                })?;
                Some(Json::Array(items))
            }
            b'{' => {
                let mut properties = Vec::new();
                self.list(b'}', |this| {
                    this.skip_spaces();
                    let name = this.string()?;
                    this.skip_spaces();
                    this.skip(":")?;
                    properties.push((name, this.value(depth + 1)?));
                    Some(())
                })?;
                Some(Json::Object(Object(properties)))
            }
            _ => self.number().map(Json::Number),
        }
    }

    fn list(&mut self, end: u8, mut item: impl FnMut(&mut Self) -> Option<()>) -> Option<()> {
        self.at += 1;
        self.skip_spaces();
        if self.peek()? == end {
            self.at += 1;
            return Some(());
        }
        loop {
            item(self)?;
            self.skip_spaces();
            let next = self.peek()?;
            self.at += 1;
            if next == end {
                return Some(());
            }
            if next != b',' {
                return None;
            }
        }
    }

    fn digits(&mut self) -> Option<()> {
        let start = self.at;
        while self.peek().is_some_and(|byte| byte.is_ascii_digit()) {
            self.at += 1;
        }
        (self.at > start).then_some(())
    }

    fn number(&mut self) -> Option<f64> {
        let start = self.at;
        if self.peek() == Some(b'-') {
            self.at += 1;
        }
        if self.peek() == Some(b'0') {
            self.at += 1;
        } else {
            self.digits()?;
        }
        if self.peek() == Some(b'.') {
            self.at += 1;
            self.digits()?;
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            self.at += 1;
            if matches!(self.peek(), Some(b'+' | b'-')) {
                self.at += 1;
            }
            self.digits()?;
        }
        self.text[start..self.at].parse().ok()
    }

    fn string(&mut self) -> Option<String> {
        self.skip("\"")?;
        let mut units: Option<Vec<u16>> = None;
        let mut start = self.at;
        loop {
            match self.peek()? {
                b'"' => {
                    let rest = &self.text[start..self.at];
                    self.at += 1;
                    return Some(match units {
                        None => rest.to_owned(),
                        Some(mut units) => {
                            units.extend(rest.encode_utf16());
                            String::from_utf16_lossy(&units)
                        }
                    });
                }
                b'\\' => {
                    let units = units.get_or_insert_default();
                    units.extend(self.text[start..self.at].encode_utf16());
                    self.at += 1;
                    let escape = self.peek()?;
                    self.at += 1;
                    units.push(match escape {
                        b'"' | b'\\' | b'/' => u16::from(escape),
                        b'b' => 8,
                        b'f' => 12,
                        b'n' => 10,
                        b'r' => 13,
                        b't' => 9,
                        b'u' => {
                            let hex = self.text.get(self.at..self.at + 4)?;
                            self.at += 4;
                            let is_hex = hex.bytes().all(|byte| byte.is_ascii_hexdigit());
                            u16::from_str_radix(hex, 16).ok().filter(|_| is_hex)?
                        }
                        _ => return None,
                    });
                    start = self.at;
                }
                0..=0x1f => return None,
                _ => self.at += 1,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(text: &str) -> Option<(Object, bool)> {
        read_config(text).map(|read| (read.value, read.has_wrong_value))
    }

    fn object(properties: &[(&str, Json)]) -> Object {
        Object(
            properties
                .iter()
                .map(|(name, value)| ((*name).to_owned(), value.clone()))
                .collect(),
        )
    }

    #[test]
    fn json_is_read() {
        let text = r#" {"a": [1, -2.5e1, true, false, null], "b": "\u0041\ud83d\ude00\n\/", "c": {}} "#;
        let expected = object(&[
            (
                "a",
                Json::Array(vec![
                    Json::Number(1.0),
                    Json::Number(-25.0),
                    Json::Bool(true),
                    Json::Bool(false),
                    Json::Null,
                ]),
            ),
            ("b", Json::String("A\u{1f600}\n/".to_owned())),
            ("c", Json::Object(Object::default())),
        ]);
        assert_eq!(config(text), Some((expected, false)));
    }

    #[test]
    fn comments_and_trailing_commas_are_no_error() {
        let expected = object(&[("a", Json::Array(vec![Json::Number(1.0)]))]);
        for text in [
            "{\"a\": [1,],} // end",
            "/* x */ {\"a\" /* y */: [1]}",
            "\u{feff}{\"a\":[1]}",
            "\u{feff}{\"a\":[1,]}",
        ] {
            assert_eq!(config(text), Some((expected.clone(), false)), "{text}");
        }
    }

    #[test]
    fn an_empty_file_is_an_empty_object() {
        for text in ["", " \n", "// a", "/* a */"] {
            assert_eq!(config(text), Some((Object::default(), false)), "{text}");
        }
    }

    #[test]
    fn a_value_that_json_has_not_is_wrong_but_no_error_of_the_syntax() {
        let one = object(&[("a", Json::String("b".to_owned()))]);
        for text in ["{'a': \"b\"}", "{a: \"b\"}", "{\"a\": 'b'}", "[{\"a\": \"b\"}]"] {
            assert_eq!(config(text), Some((one.clone(), true)), "{text}");
        }
        assert_eq!(
            config("{\"a\": 1 + 2}"),
            Some((object(&[("a", Json::Undefined)]), true))
        );
        assert_eq!(config("5"), Some((Object::default(), true)));
        assert_eq!(config("{a, b() {}, ...c}"), Some((Object::default(), true)));
    }

    #[test]
    fn an_error_of_the_syntax_is_told() {
        for text in [
            "{",
            "{\"a\": }",
            "{\"a\": 1 \"b\": 2}",
            "{} {}",
            "{}) + ({}",
            "a",
            "({})",
            "{}, {}",
            "/* a",
            "{\"a\": \"b}",
        ] {
            assert_eq!(config(text), None, "{text}");
        }
    }

    #[test]
    fn a_name_that_is_written_twice_has_the_last_value_at_the_first_place() {
        let read = read_package(r#"{"b": 1, "2": 0, "a": 2, "b": 3, "1": 0, "01": 0}"#);
        assert_eq!(read.keys(), ["1", "2", "b", "a", "01"]);
        assert_eq!(read.get("b"), Some(&Json::Number(3.0)));
    }

    #[test]
    fn what_is_nested_too_deep_is_broken_and_does_not_crash() {
        for depth in [2000, 50_000] {
            let text = format!("{{\"a\": {}{}}}", "[".repeat(depth), "]".repeat(depth));
            assert_eq!(config(&text), None);
            assert_eq!(read_package(&text), Object::default());
        }
    }
}
