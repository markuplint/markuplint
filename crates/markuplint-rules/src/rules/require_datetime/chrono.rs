//! A port of the parts of [chrono-node](https://github.com/wanasit/chrono) that TS `require-datetime` reads a
//! date in natural language with: `chrono[lang].casual.parse(text)` of eight languages.
//!
//! The rule suggests a value for `datetime`, and what is suggested is decided by details: which of two overlapping
//! results stays, whether a component is said by the text or implied, how the year of `Jan 5` is guessed. So the port
//! follows the algorithms and the regular expressions of chrono-node, file by file and in the order of its parsers and
//! refiners, instead of reading the same formats in another way. The names of the files and the functions are those of
//! chrono-node, so that a new version can be compared with the port.
//!
//! Left out, because the rule does not reach them: the other languages, the strict mode, the options (`forwardDate`,
//! `timezones`, a reference in another time zone), and the tags that no refiner reads.
//!
//! The regular expressions run on [`JsRegex`](markuplint_types::check::js_regex::JsRegex), which reads them as
//! JavaScript does, and the dates on [`date::JsDate`]. Offsets are in bytes; a length that chrono-node compares is
//! counted in UTF-16 code units.
//!
//! What chrono-node gives for some hundred texts is in `expected.ndjson`, with which the tests compare the port.
//!
//! chrono-node is Copyright (c) 2014, Wanasit Tanakitrungruang, under the MIT License, whose text is in `LICENSE` beside
//! the files of the port.

// The numbers are those of JavaScript: `NaN` is a value, and integers are compared as they are
#![allow(clippy::float_cmp, clippy::cast_possible_truncation, clippy::cast_precision_loss)]

mod calculation;
mod common;
pub mod date;
mod locales;
mod pattern;
pub mod results;
mod timezone;

#[cfg(test)]
mod tests;

use std::sync::LazyLock;

use markuplint_types::check::js_regex::JsRegex;
use markuplint_types::js_string::code_units;

use calculation::duration::Duration;
use calculation::weekdays::{Modifier, components_at_weekday};
use pattern::Match;
pub use results::{Component, ParsingComponents, ParsingResult, Reference};

/// A language that chrono-node reads.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Locale {
    En,
    Ja,
    Fr,
    Nl,
    Ru,
    De,
    Pt,
    Zh,
}

impl Locale {
    /// The languages in the order in which the rule tries them (TS `defaultLangs`).
    pub const ALL: [Self; 8] = [
        Self::En,
        Self::Ja,
        Self::Fr,
        Self::Nl,
        Self::Ru,
        Self::De,
        Self::Pt,
        Self::Zh,
    ];

    pub fn from_name(name: &str) -> Option<Self> {
        Some(match name {
            "en" => Self::En,
            "ja" => Self::Ja,
            "fr" => Self::Fr,
            "nl" => Self::Nl,
            "ru" => Self::Ru,
            "de" => Self::De,
            "pt" => Self::Pt,
            "zh" => Self::Zh,
            _ => return None,
        })
    }

    /// `chrono[lang].casual`. Its regular expressions are compiled when the language is first tried.
    fn chrono(self) -> &'static Chrono {
        static EN: LazyLock<Chrono> = LazyLock::new(locales::en::casual);
        static JA: LazyLock<Chrono> = LazyLock::new(locales::ja::casual);
        static FR: LazyLock<Chrono> = LazyLock::new(locales::fr::casual);
        static NL: LazyLock<Chrono> = LazyLock::new(locales::nl::casual);
        static RU: LazyLock<Chrono> = LazyLock::new(locales::ru::casual);
        static DE: LazyLock<Chrono> = LazyLock::new(locales::de::casual);
        static PT: LazyLock<Chrono> = LazyLock::new(locales::pt::casual);
        static ZH: LazyLock<Chrono> = LazyLock::new(locales::zh::casual);
        match self {
            Self::En => &EN,
            Self::Ja => &JA,
            Self::Fr => &FR,
            Self::Nl => &NL,
            Self::Ru => &RU,
            Self::De => &DE,
            Self::Pt => &PT,
            Self::Zh => &ZH,
        }
    }

    /// `chrono[lang].casual.parse(text, reference)`. The index and the text of a result are those in the
    /// [`code_units`] of `text`.
    pub fn parse(self, text: &str, reference: &Reference) -> Vec<ParsingResult> {
        self.chrono().parse(&Context {
            text: &code_units(text),
            reference: reference.clone(),
        })
    }
}

/// `ParsingContext`
pub struct Context<'a> {
    /// The [`code_units`] of the text, so that each of its characters is one of JavaScript: a pattern of chrono-node, which
    /// has no `u` flag, may cut a character in two, and what it matches is found again by its length.
    text: &'a str,
    reference: Reference,
}

impl Context<'_> {
    /// `text.substring(from)`
    fn text_from(&self, from: usize) -> &str {
        self.text.get(from..).unwrap_or_default()
    }

    /// `text.substring(0, to)`
    fn text_before(&self, to: usize) -> &str {
        self.text.get(..to).unwrap_or(self.text)
    }

    /// `text.substring(from, to)`, which takes the offsets in either order.
    fn substring(&self, from: usize, to: usize) -> &str {
        let end = self.text.len();
        let (from, to) = (from.min(end), to.min(end));
        self.text.get(from.min(to)..from.max(to)).unwrap_or_default()
    }

    /// The byte offset that is `units` UTF-16 code units after another one.
    fn skip(&self, from: usize, units: usize) -> usize {
        self.text.len() - pattern::skip(self.text_from(from), units).len()
    }

    /// `createParsingComponents()`
    fn components(&self) -> ParsingComponents {
        ParsingComponents::new(&self.reference)
    }

    /// `createParsingResult(index, text, start)`
    #[allow(clippy::unused_self)]
    fn result(&self, index: usize, text: &str, start: ParsingComponents) -> ParsingResult {
        ParsingResult {
            index,
            text: text.to_owned(),
            start,
            end: None,
        }
    }

    /// The result that a parser has when it returns only the components of `found`.
    fn result_of(&self, found: &Match, start: ParsingComponents) -> ParsingResult {
        self.result(found.index, found.text(), start)
    }

    /// The result of `ParsingComponents.createRelativeFromReference()`
    fn relative_result(&self, found: &Match, duration: Duration) -> ParsingResult {
        self.result_of(found, ParsingComponents::relative(&self.reference, duration))
    }

    /// The result of `createParsingComponentsAtWeekday()`
    fn weekday_result(&self, found: &Match, weekday: f64, modifier: Option<Modifier>) -> ParsingResult {
        self.result_of(found, components_at_weekday(&self.reference, weekday, modifier))
    }

    /// Whether the character before the byte offset is one of `\w`.
    fn follows_word_character(&self, index: usize) -> bool {
        self.text_before(index)
            .ends_with(|c: char| c.is_ascii_alphanumeric() || c == '_')
    }
}

type Extract = Box<dyn Fn(&Context<'_>, &mut Match) -> Option<ParsingResult> + Send + Sync>;

/// A parser of chrono-node: a regular expression, and what is read from its match.
pub struct Parser {
    pattern: JsRegex,
    /// Whether the first group of the pattern is the boundary before it
    has_boundary: bool,
    extract: Extract,
}

impl Parser {
    /// A parser that takes the match as it is.
    fn new(
        pattern: JsRegex,
        extract: impl Fn(&Context<'_>, &mut Match) -> Option<ParsingResult> + Send + Sync + 'static,
    ) -> Self {
        Self {
            pattern,
            has_boundary: false,
            extract: Box::new(extract),
        }
    }

    /// `AbstractParserWithWordBoundaryChecking`, with the boundary that it has by default.
    fn with_word_boundary(
        inner_pattern: &str,
        flags: &str,
        inner_extract: impl Fn(&Context<'_>, &mut Match) -> Option<ParsingResult> + Send + Sync + 'static,
    ) -> Self {
        Self::with_left_boundary("(\\W|^)", inner_pattern, flags, inner_extract)
    }

    /// `AbstractParserWithWordBoundaryChecking`, with the boundary of `patternLeftBoundary()`.
    fn with_left_boundary(
        left_boundary: &str,
        inner_pattern: &str,
        flags: &str,
        inner_extract: impl Fn(&Context<'_>, &mut Match) -> Option<ParsingResult> + Send + Sync + 'static,
    ) -> Self {
        Self {
            pattern: pattern::regex(&format!("{left_boundary}{inner_pattern}"), flags),
            has_boundary: true,
            extract: Box::new(inner_extract),
        }
    }

    /// `Chrono.executeParser()`
    fn execute(&self, context: &Context<'_>) -> Vec<ParsingResult> {
        let mut results = Vec::new();
        let mut from = 0;
        while let Some(mut found) = Match::find(&self.pattern, context.text_from(from), from) {
            if self.has_boundary {
                found.strip_boundary();
            }
            if let Some(result) = (self.extract)(context, &mut found) {
                from = result.text_end();
                results.push(result);
            } else {
                let next = context.text_from(found.index).chars().next();
                from = found.index + next.map_or(0, char::len_utf8);
                if next.is_none() {
                    break;
                }
            }
        }
        results
    }
}

/// A refiner of chrono-node: it merges, corrects or drops the results of the parsers.
type Refiner = Box<dyn Fn(&Context<'_>, Vec<ParsingResult>) -> Vec<ParsingResult> + Send + Sync>;

/// `Chrono`: the parsers and the refiners of a language, in the order in which they run.
pub struct Chrono {
    parsers: Vec<Parser>,
    refiners: Vec<Refiner>,
}

impl Chrono {
    fn parse(&self, context: &Context<'_>) -> Vec<ParsingResult> {
        let mut results: Vec<ParsingResult> = self.parsers.iter().flat_map(|parser| parser.execute(context)).collect();
        results.sort_by_key(|result| result.index);
        self.refiners
            .iter()
            .fold(results, |results, refiner| refiner(context, results))
    }
}
