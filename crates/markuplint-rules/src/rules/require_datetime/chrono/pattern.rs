//! chrono-node `utils/pattern.js`, and what the parsers read numbers and matches with.

use std::ops::Range;
use std::sync::LazyLock;

use markuplint_types::check::js_regex::JsRegex;

/// A table of words, in the order of the object of chrono-node.
pub type Dictionary<T> = &'static [(&'static str, T)];

/// `DICTIONARY[key]`
pub fn look_up<T: Copy>(dictionary: Dictionary<T>, key: &str) -> Option<T> {
    dictionary
        .iter()
        .find(|(word, _)| *word == key)
        .map(|(_, value)| *value)
}

/// `matchAnyPattern()`: the words of a dictionary, the longest first.
pub fn match_any_pattern<T>(dictionary: Dictionary<T>) -> String {
    let mut terms: Vec<&str> = dictionary.iter().map(|(word, _)| *word).collect();
    terms.sort_by_key(|term| std::cmp::Reverse(length(term)));
    format!("(?:{})", terms.join("|").replace('.', "\\."))
}

/// `repeatedTimeunitPattern()`. The groups of the pattern of a unit do not capture in the result.
pub fn repeated_timeunit_pattern(prefix: &str, single_timeunit_pattern: &str, connector_pattern: &str) -> String {
    let mut no_capture = String::with_capacity(single_timeunit_pattern.len() + 16);
    let mut rest = single_timeunit_pattern;
    while let Some(at) = rest.find('(') {
        let (before, after) = rest.split_at(at + 1);
        no_capture.push_str(before);
        if !after.starts_with('?') {
            no_capture.push_str("?:");
        }
        rest = after;
    }
    no_capture.push_str(rest);
    format!("{prefix}{no_capture}(?:{connector_pattern}{no_capture}){{0,10}}")
}

/// The connector that `repeatedTimeunitPattern()` has by default.
pub const DEFAULT_CONNECTOR_PATTERN: &str = "\\s{0,5},?\\s{0,5}";

/// JS `text.length`, of a text of the [context](super::Context).
pub fn length(text: &str) -> usize {
    text.chars().count()
}

/// JS `text.substring(units)`, of a text of the [context](super::Context).
pub fn skip(text: &str, units: usize) -> &str {
    let mut characters = text.chars();
    characters.by_ref().take(units).for_each(drop);
    characters.as_str()
}

/// JS `parseInt(text)`
pub fn parse_int(text: &str) -> f64 {
    let text = trim_start(text);
    let digits = text.strip_prefix(['+', '-']).unwrap_or(text);
    let end = digits.find(|c: char| !c.is_ascii_digit()).unwrap_or(digits.len());
    let number = digits[..end].parse().unwrap_or(f64::NAN);
    if text.starts_with('-') { -number } else { number }
}

/// JS `parseFloat(text)` of a number that is written with digits and at most one point.
pub fn parse_float(text: &str) -> f64 {
    let text = trim_start(text);
    let mut has_point = false;
    let end = text
        .find(|c: char| !(c.is_ascii_digit() || c == '.' && !std::mem::replace(&mut has_point, true)))
        .unwrap_or(text.len());
    text[..end].parse().unwrap_or(f64::NAN)
}

/// JS `text.trim()`
pub fn trim(text: &str) -> &str {
    text.trim_matches(markuplint_core::js::is_js_whitespace)
}

fn trim_start(text: &str) -> &str {
    text.trim_start_matches(markuplint_core::js::is_js_whitespace)
}

/// A regular expression of chrono-node, compiled when it is first used.
pub type LazyRegex = LazyLock<JsRegex>;

/// `new RegExp(pattern, flags)` of a pattern of chrono-node.
///
/// # Panics
///
/// When the pattern cannot be read, which the tests rule out: they use every pattern.
pub fn regex(pattern: &str, flags: &str) -> JsRegex {
    JsRegex::for_code_units(pattern, flags)
        .unwrap_or_else(|| panic!("the pattern of chrono-node cannot be read: {pattern}"))
}

/// A regular expression literal of chrono-node: `js!(r"^\d+$")` is `/^\d+$/`, `js!(r"few", "i")` is `/few/i`.
macro_rules! js {
    ($pattern:expr) => {
        js!($pattern, "")
    };
    ($pattern:expr, $flags:expr) => {{
        static REGEX: $crate::rules::require_datetime::chrono::pattern::LazyRegex =
            ::std::sync::LazyLock::new(|| $crate::rules::require_datetime::chrono::pattern::regex($pattern, $flags));
        &*REGEX
    }};
}
pub(crate) use js;

/// The match of the pattern of a parser, in the text of the context.
#[derive(Debug)]
pub struct Match {
    /// JS `match.index`, as a byte offset. A parser that finds nothing in the match may move it: the search goes on
    /// after it.
    pub index: usize,
    groups: Vec<Option<String>>,
    /// Where each of the groups is in the text of the context, in bytes
    ranges: Vec<Option<Range<usize>>>,
    named: Vec<(String, String)>,
}

impl Match {
    /// `regex.exec(text)`, with `offset` the byte offset of `text` in the text of the context.
    pub fn find(regex: &JsRegex, text: &str, offset: usize) -> Option<Self> {
        let captures = regex.captures(text)?;
        let ranges: Vec<_> = captures
            .ranges
            .into_iter()
            .map(|range| range.map(|range| range.start + offset..range.end + offset))
            .collect();
        Some(Self {
            index: ranges.first()?.as_ref()?.start,
            groups: captures.numbered,
            ranges,
            named: captures.named,
        })
    }

    /// Drops the first group, the boundary before the pattern of a parser, from the match
    /// (`AbstractParserWithWordBoundaryChecking`).
    pub fn strip_boundary(&mut self) {
        if self.groups.len() < 2 {
            return;
        }
        self.index = self.end_of(1);
        self.ranges.remove(1);
        if let Some(Some(range)) = self.ranges.first_mut() {
            range.start = self.index;
        }
        if let (Some(header), Some(Some(text))) = (self.groups.remove(1), self.groups.first_mut()) {
            text.drain(..header.len());
        }
    }

    /// `match[0]`
    pub fn text(&self) -> &str {
        self.get(0).unwrap_or_default()
    }

    /// `match[group]`, `None` for `undefined`.
    pub fn get(&self, group: usize) -> Option<&str> {
        self.groups.get(group)?.as_deref()
    }

    /// `match[group]` as a condition: a group that is empty is `None` too.
    pub fn truthy(&self, group: usize) -> Option<&str> {
        self.get(group).filter(|text| !text.is_empty())
    }

    /// `match[group]` of a group that always takes part.
    pub fn group(&self, group: usize) -> &str {
        self.get(group).unwrap_or_default()
    }

    /// `match.groups[name]`
    pub fn named(&self, name: &str) -> Option<&str> {
        self.named
            .iter()
            .find(|(group, _)| group == name)
            .map(|(_, text)| text.as_str())
    }

    /// The byte offset of a group (`match.indices[group][0]`), and [`Self::index`] for one that took no part.
    pub fn start_of(&self, group: usize) -> usize {
        self.range(group).map_or(self.index, |range| range.start)
    }

    /// The byte offset after a group (`match.indices[group][1]`), and [`Self::index`] for one that took no part.
    pub fn end_of(&self, group: usize) -> usize {
        self.range(group).map_or(self.index, |range| range.end)
    }

    fn range(&self, group: usize) -> Option<&Range<usize>> {
        self.ranges.get(group)?.as_ref()
    }

    /// The byte offset after the match.
    pub fn end(&self) -> usize {
        self.end_of(0)
    }
}

/// `Object.keys(dictionary).join("|")`
pub fn match_words<T>(dictionary: Dictionary<T>) -> String {
    let words: Vec<&str> = dictionary.iter().map(|(word, _)| *word).collect();
    words.join("|")
}
