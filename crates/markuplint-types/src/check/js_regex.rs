//! A JavaScript regular expression, as far as a pattern of a spec, an option or a ported library needs one.
//!
//! `regress` matches, and the module `pattern` reads the pattern and writes what `regress` is given for it.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ops::Range;
use std::rc::Rc;

use regress::backends;

use self::pattern::{Reading, TextReading};
use crate::js_string::is_line_terminator;

mod pattern;

/// A compiled JavaScript regular expression.
pub struct JsRegex {
    regex: regress::Regex,
    text: TextReading,
    /// See [`pattern::Written::nests_loops`].
    nests_loops: bool,
    /// The name and the number of each named group. `regress` gives them in another order in a lookbehind.
    names: Vec<(String, usize)>,
}

/// The groups of the first match of a [`JsRegex`].
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct JsCaptures {
    /// `numbered[i]` is `$i` (`$0` is the whole match); a group that did not take part is `None`. Half of a character,
    /// which a group may hold in JavaScript, is U+FFFD: a Rust string has no such thing.
    pub numbered: Vec<Option<String>>,
    /// Where each group of `numbered` is in the text, in bytes (JS `match.indices` counts UTF-16 code units). A place
    /// between the halves of a character is the start of the character, so the length of a range is not always that of
    /// the string.
    pub ranges: Vec<Option<Range<usize>>>,
    /// The named groups that took part, in the order of the pattern.
    pub named: Vec<(String, String)>,
}

/// The flags, then the pattern, to the compiled expression (`None` for one that cannot be read).
/// Two levels, so that a hit is looked up by `&str` without building a key.
type Cache = HashMap<String, HashMap<String, Option<Rc<JsRegex>>>>;

thread_local! {
    static CACHE: RefCell<Cache> = RefCell::default();
}

/// Splits `/body/flags`, the way a pattern of a spec or an option names a regular expression:
/// JS `/^\/(.*)\/([…]*)$/` with the flag letters `flags`. `.` is any character but a JS line
/// terminator, so a pattern with one is not a literal; the body may be empty.
///
/// The last `/` ends the body (the greedy `(.*)` reaches it first, and a flag letter is never
/// `/`).
#[must_use]
pub fn split_literal<'a>(pattern: &'a str, flags: &str) -> Option<(&'a str, &'a str)> {
    let rest = pattern.strip_prefix('/')?;
    let end = rest.rfind('/')?;
    let (body, tail) = (&rest[..end], &rest[end + 1..]);
    (tail.chars().all(|c| flags.contains(c)) && !body.contains(is_line_terminator)).then_some((body, tail))
}

/// The flag letters of a JavaScript regular expression literal.
const LITERAL_FLAGS: &str = "dgimsuvy";

/// TS `regexParser` of `@markuplint/shared`: a configuration value in the form of a regular expression literal,
/// `/pattern/flags`, as that regular expression, `ignore_case` adding `i` to the flags that are written.
///
/// `g` and `y` would carry `lastIndex` over to the next text, which every reader in TS resets: `g` changes nothing then,
/// and `y` anchors the match at the start of the text, which `^` is not under the `m` flag.
///
/// `None` for a string that is not in this form, and `Some(None)` for a literal that `RegExp` rejects: a pattern that
/// cannot be read, a flag given twice, `u` with `v`.
#[must_use]
pub fn read_literal(text: &str, ignore_case: bool) -> Option<Option<Rc<JsRegex>>> {
    let (body, flags) = split_literal(text, LITERAL_FLAGS).filter(|(body, _)| !body.is_empty())?;
    let repeated = flags.char_indices().any(|(i, c)| flags[i + c.len_utf8()..].contains(c));
    if repeated || (flags.contains('u') && flags.contains('v')) {
        return Some(None);
    }
    let mut flags = flags.to_owned();
    if ignore_case && !flags.contains('i') {
        flags.push('i');
    }
    let regex = JsRegex::cached(body, &flags);
    Some(if flags.contains('y') {
        // Only a pattern that can be read alone is one here (`a)(b`)
        regex.and_then(|_| JsRegex::cached(&format!("(?<![\\s\\S])(?:{body})"), &flags))
    } else {
        regex
    })
}

/// What a message says after a pattern of a configuration, a literal or not, that cannot be read: the reason when it is
/// one of JavaScript whose groups, classes or quantifiers are more than what can be read here, and nothing for another.
/// The parentheses and brackets are only counted, so one that has a mistake too may be told to be too large.
#[must_use]
pub fn reason_of_unread(pattern: &str) -> &'static str {
    let (body, flags) = split_literal(pattern, LITERAL_FLAGS).unwrap_or((pattern, ""));
    if pattern::is_too_deep(body, flags.contains('v')) || JsRegex::compile(body, flags).is_err_and(|limit| limit) {
        ": it has more groups, classes or quantifiers than the Rust engine reads"
    } else {
        ""
    }
}

impl JsRegex {
    /// [`JsRegex::new`] compiled once per `(pattern, flags)` on a thread. The patterns come from a
    /// spec or from the options of a rule, which are read once per element, so a pattern compiled
    /// where it is read is compiled once per element; a config names few of them, so the cache
    /// stays small; a pattern that `nodeRules` gives to one element only is still one entry. A
    /// pattern that cannot be read is kept as `None`, so it is not tried again either.
    ///
    /// The cache is per thread, so that a hit takes no lock and builds no key.
    #[must_use]
    pub fn cached(pattern: &str, flags: &str) -> Option<Rc<Self>> {
        let found = CACHE.with(|cache| {
            cache
                .borrow()
                .get(flags)
                .and_then(|patterns| patterns.get(pattern))
                .cloned()
        });
        if let Some(found) = found {
            return found;
        }
        let compiled = Self::new(pattern, flags).map(Rc::new);
        CACHE.with(|cache| {
            cache
                .borrow_mut()
                .entry(flags.to_owned())
                .or_default()
                .insert(pattern.to_owned(), compiled.clone());
        });
        compiled
    }

    /// JS `new RegExp(pattern, flags)`: `None` when it rejects the pattern. Of the flags, `d`, `g` and `y` are not read.
    #[must_use]
    pub fn new(pattern: &str, flags: &str) -> Option<Self> {
        Self::compile(pattern, flags).ok()
    }

    /// [`Self::new`] for texts that [`code_units`](crate::js_string::code_units) has written, so that a group that has
    /// half of a character is a slice of the text. With the `u` or the `v` flag, the two halves of a character are one
    /// again for the pattern.
    #[must_use]
    pub fn for_code_units(pattern: &str, flags: &str) -> Option<Self> {
        let mut regex = Self::new(pattern, flags)?;
        regex.text.is_split = true;
        Some(regex)
    }

    /// [`Self::new`], with whether `regress` rejects the pattern for a limit that it has.
    fn compile(pattern: &str, flags: &str) -> Result<Self, bool> {
        let has = |flag: char| flags.contains(flag);
        let reading = Reading {
            unicode: has('u') || has('v'),
            sets: has('v'),
            ignores_case: has('i'),
        };
        let options = regress::Flags {
            icase: reading.ignores_case,
            multiline: has('m'),
            dot_all: has('s'),
            // The strict grammar of the `u` flag is that of the `v` flag as well
            unicode: reading.unicode,
            unicode_sets: reading.sets,
            ..regress::Flags::default()
        };
        let written = pattern::write(pattern, reading).ok_or(false)?;
        let regex = regress::Regex::with_flags(&written.pattern, options)
            .map_err(|error| error.text.contains("limit exceeded") || error.text.contains("too deeply nested"))?;
        Ok(Self {
            regex,
            text: written.text,
            nests_loops: written.nests_loops,
            names: written.names,
        })
    }

    /// The first match in a text that is written as [`TextReading::text`] does. `PikeVMExecutor` always ends, and takes
    /// some ten times as long as the other one, so only the patterns that need it are given to it.
    ///
    /// As in JavaScript, nothing gives a match up: the time that a pattern like `(a+)+$` takes grows exponentially with
    /// the text.
    fn find(&self, text: &str) -> Option<regress::Match> {
        if self.nests_loops {
            backends::find::<backends::PikeVMExecutor>(&self.regex, text, 0).next()
        } else {
            self.regex.find(text)
        }
    }

    /// The groups of JS `re.exec(text)`.
    #[must_use]
    pub fn captures(&self, text: &str) -> Option<JsCaptures> {
        let read = self.text.text(text);
        let found = self.find(&read)?;
        let is_rewritten = read.len() != text.len();
        let units: Option<Vec<u16>> = (is_rewritten && !self.text.is_split).then(|| text.encode_utf16().collect());
        let unit_at = |offset: usize| self.text.units_before(&read, offset);
        let offset_of = |offset: usize| {
            if !is_rewritten {
                return offset;
            }
            text.char_indices()
                .flat_map(|(offset, c)| std::iter::repeat_n(offset, self.text.length_of(c)))
                .nth(unit_at(offset))
                .unwrap_or(text.len())
        };
        let text_of = |range: Range<usize>| match &units {
            Some(units) => String::from_utf16_lossy(&units[unit_at(range.start)..unit_at(range.end)]),
            None => text[offset_of(range.start)..offset_of(range.end)].to_owned(),
        };
        let numbered: Vec<_> = found.groups().map(|group| group.map(text_of)).collect();
        Some(JsCaptures {
            named: self
                .names
                .iter()
                .filter_map(|(name, number)| Some((name.clone(), numbered.get(*number)?.clone()?)))
                .collect(),
            numbered,
            ranges: found
                .groups()
                .map(|group| group.map(|range| offset_of(range.start)..offset_of(range.end)))
                .collect(),
        })
    }

    /// JS `re.test(text)`.
    #[must_use]
    pub fn is_match(&self, text: &str) -> bool {
        self.find(&self.text.text(text)).is_some()
    }
}

#[cfg(test)]
mod tests;
