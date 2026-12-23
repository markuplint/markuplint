//! What `regress` is given for a pattern and for a text, so that it matches as ECMAScript defines.
//!
//! A pattern is read by the grammar of ECMAScript here, and written in the part of it that `regress` reads alike. Where a
//! difference of `regress` is the reason for what is written, the item that writes it says so:
//!
//! - [`CASED_APART`]: the `i` flag folds the case as with the `u` flag.
//! - [`Part::has_counted_loop`]: the iterations of a loop in a loop are counted wrong.
//! - [`join`]: a pattern of many alternatives overflows the stack.
//! - [`back_reference`] and [`write()`]: a group that refers to itself, and groups that have one name.
//! - [`Writer::name_group`]: a name that is given to two groups which may both take part is not rejected.
//! - [`Writer::escape`]: a quantifier of `\b`, and the order of the strings of a property.
//! - [`Writer::not_word`]: `\W` in a class with the `i` flag.
//! - [`class_set`]: the case of a negated operand, and the strings of a class.
//!
//! The tests of [`super`] have what Node.js answers for each of them. When a new version of `regress` fails one, the
//! difference is to be written here; when it has no difference any more, no test tells, and the item can go if the tests
//! pass without it.
//!
//! What is left:
//!
//! - A pattern is not read when its groups or its classes are too deep in one another (256, with the groups that are
//!   written here), or when it has more than 65,535 groups or quantifiers.
//! - With the `i` and the `v` flag, a class that has a string beside a property of strings (`[\q{ab}\p{RGI_Emoji}]`) does
//!   not match the string in a lookbehind.
//! - V8 is not followed where it leaves ECMAScript: with the `u` flag it finds a match that starts within a character
//!   (`\B` in `😀`), and none of `[^a]$` in `-😀`. It does not fold the case of a string of one character (`[\q{a}]`), nor
//!   that of a property (`\p{ASCII}` does not match `ſ` with the `i` and the `v` flag).
//! - The version of Unicode is that of `regress`, so a letter that is newer than it, or than that of Node.js, may be in
//!   `\p{…}` for one of the two only.
//! - A loop of some million iterations that match nothing (`(?:a?){10000000}`) takes some hundred megabytes, where V8
//!   throws.
//!
//! @see <https://tc39.es/ecma262/multipage/text-processing.html#sec-patterns>
//! @see <https://tc39.es/ecma262/multipage/additional-ecmascript-features-for-web-browsers.html#sec-regular-expressions-patterns>

use std::borrow::Cow;
use std::collections::BTreeSet;
use std::fmt::Write as _;
use std::ops::RangeInclusive;

use self::class_set::Set;
use crate::js_string::{HALVES, SURROGATES, from_code_units};

mod class_set;

/// The private characters that stand for [`CASED_APART`], from the first one on.
const WITHOUT_CASE: u32 = 0x10_F700;

/// The characters that JavaScript gives no other case, or not the one that `regress` gives them, when neither the `u` nor
/// the `v` flag is set:
///
/// - `ı` and `ſ`, whose upper case is in ASCII, and `K`, which `k` does not have as its upper case
/// - `ᾈ`, whose upper case is more than one character
/// - `Ω` and `ẞ`, which are upper cases that their lower case does not have as its own
///
/// They are all such characters of the BMP. A new version of Unicode may add one: match each letter with each of its cases
/// in Node.js and here to find it.
///
/// @see <https://tc39.es/ecma262/multipage/text-processing.html#sec-runtime-semantics-canonicalize-ch>
const CASED_APART: [RangeInclusive<u32>; 15] = [
    0x131..=0x131,
    0x17F..=0x17F,
    0x3F4..=0x3F4,
    0x1E9E..=0x1E9E,
    0x1F88..=0x1F8F,
    0x1F98..=0x1F9F,
    0x1FA8..=0x1FAF,
    0x1FBC..=0x1FBC,
    0x1FCC..=0x1FCC,
    0x1FD3..=0x1FD3,
    0x1FE3..=0x1FE3,
    0x1FFC..=0x1FFC,
    0x2126..=0x2126,
    0x212A..=0x212B,
    0xFB06..=0xFB06,
];

/// How deep groups are read in one another, which is as deep as `regress` reads.
const MAX_DEPTH: usize = 256;

/// How many alternatives are written side by side.
const MAX_ALTERNATIVES: usize = 8;

/// The longest text that is written twice for `+`, so that loops in loops do not multiply it.
const MAX_REPEATED_LENGTH: usize = 256;

/// The characters of ASCII that `\W` has.
const NOT_WORD: &str = r"\x00-\x2F\x3A-\x40\x5B-\x5E\x60\x7B-\x7F";

/// The flags that a pattern is read with.
#[derive(Clone, Copy)]
pub(super) struct Reading {
    /// The `u` or the `v` flag.
    pub unicode: bool,
    /// The `v` flag.
    pub sets: bool,
    /// The `i` flag.
    pub ignores_case: bool,
}

/// How a text is written for a pattern.
#[derive(Clone, Copy)]
pub(super) struct TextReading {
    /// Without the `u` and the `v` flag, a character outside the BMP is its two code units.
    has_halves: bool,
    /// Whether [`CASED_APART`] is written as characters that have no case.
    has_cases_apart: bool,
    /// Whether the texts are those of [`code_units`](crate::js_string::code_units), whose characters are code units.
    pub is_split: bool,
}

impl TextReading {
    /// The text that a pattern is matched with. When it is written anew, its length is another one, and
    /// [`Self::units_before`] tells the code units of its places.
    pub fn text(self, text: &str) -> Cow<'_, str> {
        if self.is_split && !self.has_halves {
            return from_code_units(text);
        }
        let is_rewritten =
            |c: char| self.length_of(c) == 2 || (c.len_utf16() == 1 && self.character(u32::from(c)) != u32::from(c));
        if !self.has_halves || text.is_ascii() || !text.chars().any(is_rewritten) {
            return Cow::Borrowed(text);
        }
        let mut written = String::with_capacity(text.len() * 2);
        for character in text.chars() {
            if character.len_utf16() == 2 && self.is_split {
                written.push(character);
            } else {
                let mut units = [0; 2];
                let units = character.encode_utf16(&mut units).iter();
                written.extend(units.filter_map(|unit| char::from_u32(self.character(u32::from(*unit)))));
            }
        }
        Cow::Owned(written)
    }

    /// How many code units a character of a text is.
    pub fn length_of(self, character: char) -> usize {
        if self.is_split { 1 } else { character.len_utf16() }
    }

    /// How many code units are before a byte offset of what [`Self::text`] has written anew.
    pub fn units_before(self, written: &str, offset: usize) -> usize {
        let before = &written[..offset];
        if self.has_halves {
            before.chars().count()
        } else {
            before.encode_utf16().count()
        }
    }

    /// What stands for a code unit.
    fn character(self, unit: u32) -> u32 {
        if SURROGATES.contains(&unit) {
            return HALVES + unit - SURROGATES.start();
        }
        if !self.has_cases_apart || unit < 0x80 {
            return unit;
        }
        let mut stand_in = WITHOUT_CASE;
        for characters in &CASED_APART {
            if characters.contains(&unit) {
                return stand_in + unit - characters.start();
            }
            stand_in += characters.end() - characters.start() + 1;
        }
        unit
    }

    /// The ranges that have what stands for the characters from `start` to `end`. Half of a character is nothing with the
    /// `u` flag, as no text has one.
    fn ranges(self, start: u32, end: u32) -> Vec<(u32, u32)> {
        let within = |from: u32, to: u32| Some((start.max(from), end.min(to))).filter(|(start, end)| start <= end);
        let mut apart = vec![SURROGATES];
        if self.has_cases_apart {
            apart.extend(CASED_APART);
            apart.sort_unstable_by_key(|characters| *characters.start());
        }
        let mut ranges = Vec::new();
        let mut from = 0;
        for characters in apart {
            let (first, last) = characters.into_inner();
            ranges.extend(within(from, first - 1));
            if self.has_halves {
                ranges.extend(within(first, last).map(|(start, end)| (self.character(start), self.character(end))));
            }
            from = last + 1;
        }
        ranges.extend(within(from, u32::from(char::MAX)));
        ranges
    }
}

/// A pattern as `regress` is given it.
pub(super) struct Written {
    pub pattern: String,
    pub text: TextReading,
    /// Whether a loop that is counted wrong is in one that may run more than once. The executor that `regress` uses
    /// unless another is asked for does not always end then (`(?:(?:a|)*b)*x` in `ab`). The other one costs more, as the
    /// caller says.
    pub nests_loops: bool,
    /// The name and the number of each named group, in the order of the pattern.
    pub names: Vec<(String, usize)>,
}

/// Whether the groups and the classes of a pattern are deeper in one another than [`write()`] reads.
pub(super) fn is_too_deep(pattern: &str, sets: bool) -> bool {
    let (mut depth, mut deepest) = (0_usize, 0);
    let mut is_in_class = false;
    let mut characters = pattern.chars();
    while let Some(character) = characters.next() {
        match character {
            '\\' => {
                characters.next();
            }
            ']' if is_in_class => is_in_class = false,
            _ if is_in_class => {}
            '[' if !sets => is_in_class = true,
            '(' | '[' => {
                depth += 1;
                deepest = deepest.max(depth);
            }
            ')' | ']' => depth = depth.saturating_sub(1),
            _ => {}
        }
    }
    deepest >= MAX_DEPTH
}

/// `None` for a pattern that JavaScript rejects. Some are left to `regress` to reject: the names of groups and of
/// properties, and what a quantifier cannot follow.
pub(super) fn write(pattern: &str, reading: Reading) -> Option<Written> {
    let source = Source {
        characters: if reading.unicode {
            pattern.chars().map(u32::from).collect()
        } else {
            pattern.encode_utf16().map(u32::from).collect()
        },
        at: 0,
    };
    let outline = Outline::of(&source);
    let mut writer = Writer {
        reading,
        text: TextReading {
            has_halves: !reading.unicode,
            has_cases_apart: !reading.unicode && (reading.ignores_case || outline.ignores_case),
            is_split: false,
        },
        outline,
        source,
        branches: Vec::new(),
        branch_count: 0,
        open: Vec::new(),
        capture_count: 0,
        names: Vec::new(),
        nests_loops: false,
        is_backward: false,
    };
    let (mut pattern, _) = writer.disjunction(reading.ignores_case)?;
    for name in writer.repeated_names() {
        // `regress` refers to one of the groups that have the name. No two of them take part in a match, and a reference
        // to one that does not is empty.
        let references: String = writer
            .names
            .iter()
            .filter(|group| group.name == name)
            .map(|group| back_reference(&group.number.to_string(), false))
            .collect();
        pattern = pattern.replace(&format!(r"\k<{name}>"), &references);
    }
    // A `)` that closes nothing
    writer.source.peek(0).is_none().then_some(Written {
        pattern,
        text: writer.text,
        nests_loops: writer.nests_loops,
        names: writer
            .names
            .into_iter()
            .map(|group| (group.name, group.number))
            .collect(),
    })
}

/// The characters of a pattern (its code units, without the `u` flag), and how far they are read.
struct Source {
    characters: Vec<u32>,
    at: usize,
}

impl Source {
    /// The character that comes `ahead` characters after the present one; what is no character is U+FFFD.
    fn peek(&self, ahead: usize) -> Option<char> {
        self.characters
            .get(self.at + ahead)
            .map(|&character| char::from_u32(character).unwrap_or(char::REPLACEMENT_CHARACTER))
    }

    fn is_next(&self, ahead: usize, text: &str) -> bool {
        text.chars().enumerate().all(|(i, c)| self.peek(ahead + i) == Some(c))
    }

    fn takes(&mut self, text: &str) -> bool {
        let is_next = self.is_next(0, text);
        if is_next {
            self.at += text.chars().count();
        }
        is_next
    }

    /// How many characters from `ahead` on are such ones.
    fn count(&self, ahead: usize, is_such: impl Fn(char) -> bool) -> usize {
        self.characters
            .iter()
            .skip(self.at + ahead)
            .take_while(|&&character| char::from_u32(character).is_some_and(&is_such))
            .count()
    }

    fn hexadecimal(&self, ahead: usize, count: usize) -> Option<u32> {
        (ahead..ahead + count).try_fold(0u32, |value, ahead| {
            value.checked_mul(16)?.checked_add(self.peek(ahead)?.to_digit(16)?)
        })
    }

    /// The value of `\u3042`, and with the `u` flag of `\u{3042}` and `\uD83D\uDE00`, with its length.
    fn unicode_escape(&self, unicode: bool) -> Option<(u32, usize)> {
        if !self.is_next(0, r"\u") {
            return None;
        }
        if unicode && self.is_next(2, "{") {
            let count = self.count(3, |c| c.is_ascii_hexdigit());
            let value = self
                .hexadecimal(3, count)
                .filter(|&value| value <= u32::from(char::MAX))?;
            return (count > 0 && self.is_next(3 + count, "}")).then_some((value, count + 4));
        }
        let value = self.hexadecimal(2, 4)?;
        let low = self
            .hexadecimal(8, 4)
            .filter(|low| unicode && self.is_next(6, r"\u") && (0xDC00..=0xDFFF).contains(low));
        Some(match low {
            Some(low) if (0xD800..=0xDBFF).contains(&value) => {
                (0x1_0000 + ((value - 0xD800) << 10) + (low - 0xDC00), 12)
            }
            _ => (value, 6),
        })
    }

    /// The name of `\p{…}` or `\P{…}` with its braces, and whether it is `\P`.
    fn property(&mut self) -> Option<(String, bool)> {
        let is_negated = self.peek(1) == Some('P');
        let length = self.count(2, |c| c != '}') + 1;
        let name = (2..2 + length).map(|ahead| self.peek(ahead)).collect::<Option<_>>()?;
        self.at += 2 + length;
        Some((name, is_negated))
    }
}

/// What the whole pattern says about a part of it that comes first. It is asked for without the `u` flag only.
#[derive(Clone, Copy, Default)]
struct Outline {
    capture_count: usize,
    has_names: bool,
    /// Whether a modifier adds the `i` flag to a group.
    ignores_case: bool,
}

impl Outline {
    fn of(source: &Source) -> Self {
        let mut outline = Self::default();
        let mut in_class = false;
        let mut rest = Source {
            characters: source.characters.clone(),
            at: 0,
        };
        while let Some(character) = rest.peek(0) {
            match character {
                '\\' => rest.at += 1,
                '[' => in_class = true,
                ']' => in_class = false,
                '(' if !in_class => {
                    let is_named = rest.is_next(1, "?<") && !rest.is_next(3, "=") && !rest.is_next(3, "!");
                    outline.has_names |= is_named;
                    outline.capture_count += usize::from(is_named || !rest.is_next(1, "?"));
                    let modifiers = rest.count(2, |c| "ims".contains(c));
                    outline.ignores_case |=
                        rest.is_next(1, "?") && (2..2 + modifiers).any(|ahead| rest.is_next(ahead, "i"));
                }
                _ => {}
            }
            rest.at += 1;
        }
        outline
    }
}

/// What a part of a pattern is, as far as its iterations ask.
#[derive(Clone, Copy)]
#[allow(clippy::struct_excessive_bools)]
struct Part {
    /// Whether it may match in more ways than one.
    has_choice: bool,
    may_be_empty: bool,
    has_capture: bool,
    /// Whether it has a loop that `regress` counts wrong when the loop is entered once more, and then a choice within its
    /// earlier iterations is made anew: the count is 0 there. `*` does not ask for the count, unless an iteration may be
    /// empty: an empty one ends the loop, and `regress` lets the one that it counts as the first go on (`(?:a|)*`).
    has_counted_loop: bool,
}

impl Part {
    /// What matches one character, or none.
    const CHARACTER: Self = Self {
        has_choice: false,
        may_be_empty: false,
        has_capture: false,
        has_counted_loop: false,
    };

    /// What matches nothing but the empty string.
    const EMPTY: Self = Self {
        may_be_empty: true,
        ..Self::CHARACTER
    };

    fn followed_by(self, next: Self) -> Self {
        Self {
            may_be_empty: self.may_be_empty && next.may_be_empty,
            ..self.or(next)
        }
    }

    fn or(self, other: Self) -> Self {
        Self {
            has_choice: self.has_choice || other.has_choice,
            may_be_empty: self.may_be_empty || other.may_be_empty,
            has_capture: self.has_capture || other.has_capture,
            has_counted_loop: self.has_counted_loop || other.has_counted_loop,
        }
    }
}

struct Quantifier {
    min: u32,
    max: Option<u32>,
    is_lazy: bool,
}

/// One member of a class, which is a side of a range when a hyphen is beside it.
enum ClassAtom {
    Character(u32),
    /// More than one character, as it is written.
    Escape(String),
}

struct NamedGroup {
    name: String,
    number: usize,
    /// As [`Writer::branches`] where it is.
    branches: Vec<(usize, usize)>,
}

struct Writer {
    reading: Reading,
    text: TextReading,
    outline: Outline,
    source: Source,
    /// Each group that is open, the pattern first, and which of its alternatives is read.
    branches: Vec<(usize, usize)>,
    branch_count: usize,
    /// The number and the name of each open group that captures.
    open: Vec<(usize, Option<String>)>,
    capture_count: usize,
    names: Vec<NamedGroup>,
    nests_loops: bool,
    /// Whether what is read is matched from its end to its start, as in a lookbehind.
    is_backward: bool,
}

impl Writer {
    fn disjunction(&mut self, ignores_case: bool) -> Option<(String, Part)> {
        if self.branches.len() > MAX_DEPTH {
            return None;
        }
        self.branches.push((self.branch_count, 0));
        self.branch_count += 1;
        let (first, mut part) = self.alternative(ignores_case)?;
        let mut alternatives = vec![first];
        while self.source.takes("|") {
            self.branches.last_mut()?.1 += 1;
            let (text, other) = self.alternative(ignores_case)?;
            alternatives.push(text);
            part = part.or(other);
            part.has_choice = true;
        }
        self.branches.pop();
        Some((join(alternatives), part))
    }

    fn alternative(&mut self, ignores_case: bool) -> Option<(String, Part)> {
        let mut text = String::new();
        let mut part = Part::EMPTY;
        while let Some(character) = self.source.peek(0) {
            if character == '|' || character == ')' {
                break;
            }
            let (atom, of_atom) = self.atom(character, ignores_case)?;
            let (term, of_term) = match self.quantifier()? {
                Some(quantifier) => self.repeat(&atom, of_atom, &quantifier),
                None => (atom, of_atom),
            };
            text.push_str(&term);
            part = part.followed_by(of_term);
        }
        Some((text, part))
    }

    fn atom(&mut self, character: char, ignores_case: bool) -> Option<(String, Part)> {
        match character {
            '(' => return self.group(ignores_case),
            '[' if self.reading.sets => return Set::read(&mut self.source).map(|set| set.write(ignores_case)),
            '[' => return self.class(ignores_case).map(|class| (class, Part::CHARACTER)),
            '\\' => return self.escape(ignores_case),
            '^' | '$' => {
                self.source.at += 1;
                return Some((character.to_string(), Part::EMPTY));
            }
            '.' => {
                self.source.at += 1;
                return Some((".".to_owned(), Part::CHARACTER));
            }
            '*' | '+' | '?' => return None,
            '{' | '}' | ']' if self.reading.unicode => return None,
            // A quantifier of nothing
            '{' if self.quantifier()?.is_some() => return None,
            _ => {}
        }
        let value = self.source.characters[self.source.at];
        self.source.at += 1;
        Some((self.character(value), Part::CHARACTER))
    }

    /// A character outside a class. No text has half of one with the `u` flag.
    fn character(&self, value: u32) -> String {
        let mut text = String::new();
        if self.reading.unicode && SURROGATES.contains(&value) {
            text.push_str("[]");
        } else if let Some(character) = char::from_u32(self.text.character(value)) {
            push_character(&mut text, character);
        }
        text
    }

    /// `Some(None)` where there is none. `None` for one that is out of order.
    #[allow(clippy::option_option)]
    fn quantifier(&mut self) -> Option<Option<Quantifier>> {
        let (min, max, length) = match self.source.peek(0) {
            Some('*') => (0, None, 1),
            Some('+') => (1, None, 1),
            Some('?') => (0, Some(1), 1),
            Some('{') => {
                let number = |from: usize| {
                    let count = self.source.count(from, |c| c.is_ascii_digit());
                    let value = (from..from + count)
                        .filter_map(|ahead| self.source.peek(ahead)?.to_digit(10))
                        .fold(0u32, |value, digit| value.saturating_mul(10).saturating_add(digit));
                    ((count > 0).then_some(value), from + count)
                };
                let (Some(min), mut end) = number(1) else {
                    return Some(None);
                };
                let mut max = Some(min);
                if self.source.is_next(end, ",") {
                    (max, end) = number(end + 1);
                }
                if !self.source.is_next(end, "}") {
                    return Some(None);
                }
                (min, max, end + 1)
            }
            _ => return Some(None),
        };
        self.source.at += length;
        let is_lazy = self.source.takes("?");
        max.is_none_or(|max| min <= max)
            .then_some(Some(Quantifier { min, max, is_lazy }))
    }

    /// Writes a loop as one that need not be counted, where that is the same.
    fn repeat(&mut self, atom: &str, part: Part, quantifier: &Quantifier) -> (String, Part) {
        let &Quantifier { min, max, is_lazy } = quantifier;
        self.nests_loops |= part.has_counted_loop && max.is_none_or(|max| max > 1);
        let mut repeated = Part {
            has_choice: part.has_choice || max != Some(min),
            may_be_empty: part.may_be_empty || min == 0,
            ..part
        };
        let lazy = if is_lazy { "?" } else { "" };
        let is_counted = part.has_choice && (part.may_be_empty || (min, max) != (0, None));
        if is_counted && !part.may_be_empty {
            match (min, max) {
                (0, Some(1)) if is_lazy => return (format!("(?:|{atom})"), repeated),
                (0, Some(1)) => return (format!("(?:{atom}|)"), repeated),
                // The iteration that has to be is the one that is matched first
                (1, None) if !part.has_capture && atom.len() <= MAX_REPEATED_LENGTH => {
                    let written = if self.is_backward {
                        format!("(?:{atom}*{lazy}{atom})")
                    } else {
                        format!("(?:{atom}{atom}*{lazy})")
                    };
                    return (written, repeated);
                }
                _ => {}
            }
        }
        repeated.has_counted_loop |= is_counted;
        let max = max.map_or_else(String::new, |max| max.to_string());
        (format!("{atom}{{{min},{max}}}{lazy}"), repeated)
    }

    fn group(&mut self, ignores_case: bool) -> Option<(String, Part)> {
        for lookaround in ["(?=", "(?!", "(?<=", "(?<!"] {
            if self.source.takes(lookaround) {
                let is_backward = std::mem::replace(&mut self.is_backward, lookaround.starts_with("(?<"));
                let (text, part) = self.disjunction(ignores_case)?;
                self.is_backward = is_backward;
                // No choice in it is made anew once it has matched
                let part = Part {
                    has_capture: part.has_capture,
                    ..Part::EMPTY
                };
                return self.source.takes(")").then(|| (format!("{lookaround}{text})"), part));
            }
        }
        if self.source.takes("(?<") {
            let name = self.group_name()?;
            self.name_group(&name)?;
            let start = format!("(?<{name}>");
            return self.capture(&start, Some(name), ignores_case);
        }
        if self.source.takes("(?") {
            let length = self.source.count(0, |c| c != ':' && c != ')');
            let modifiers: String = (0..length).filter_map(|ahead| self.source.peek(ahead)).collect();
            self.source.at += length;
            if !self.source.takes(":") {
                return None;
            }
            let (added, removed) = modifiers.split_once('-').unwrap_or((&modifiers, ""));
            let ignores_case = (ignores_case || added.contains('i')) && !removed.contains('i');
            let (text, part) = self.disjunction(ignores_case)?;
            return self.source.takes(")").then(|| (format!("(?{modifiers}:{text})"), part));
        }
        self.source.at += 1;
        self.capture("(", None, ignores_case)
    }

    fn capture(&mut self, start: &str, name: Option<String>, ignores_case: bool) -> Option<(String, Part)> {
        self.capture_count += 1;
        self.open.push((self.capture_count, name));
        let (text, part) = self.disjunction(ignores_case)?;
        self.open.pop();
        let part = Part {
            has_capture: true,
            ..part
        };
        self.source.takes(")").then(|| (format!("{start}{text})"), part))
    }

    /// The name of a group, up to its `>`. It is made of characters, and not of code units.
    ///
    /// @see <https://tc39.es/ecma262/multipage/text-processing.html#prod-RegExpIdentifierName>
    fn group_name(&mut self) -> Option<String> {
        let mut units = Vec::new();
        while !self.source.takes(">") {
            let (value, length) = match self.source.unicode_escape(true) {
                Some(escape) => escape,
                None => (*self.source.characters.get(self.source.at)?, 1),
            };
            self.source.at += length;
            match char::from_u32(value) {
                Some(character) => units.extend_from_slice(character.encode_utf16(&mut [0; 2])),
                None => units.push(u16::try_from(value).ok()?),
            }
        }
        // What an escape stands for would be read as what is written
        String::from_utf16(&units)
            .ok()
            .filter(|name| !name.contains(['>', '\\']))
    }

    /// `None` when a group that is in no other alternative has the name, which `regress` does not reject.
    ///
    /// @see <https://tc39.es/ecma262/multipage/text-processing.html#sec-mightbothparticipate>
    fn name_group(&mut self, name: &str) -> Option<()> {
        let is_apart = |other: &[(usize, usize)]| {
            std::iter::zip(&self.branches, other).any(|(here, there)| here.0 == there.0 && here.1 != there.1)
        };
        let is_taken = self
            .names
            .iter()
            .any(|group| group.name == name && !is_apart(&group.branches));
        self.names.push(NamedGroup {
            name: name.to_owned(),
            number: self.capture_count + 1,
            branches: self.branches.clone(),
        });
        (!is_taken).then_some(())
    }

    fn repeated_names(&self) -> BTreeSet<String> {
        let mut names = BTreeSet::new();
        self.names
            .iter()
            .filter(|group| !names.insert(&group.name))
            .map(|group| group.name.clone())
            .collect()
    }

    /// An escape outside a class.
    fn escape(&mut self, ignores_case: bool) -> Option<(String, Part)> {
        let Reading { unicode, sets, .. } = self.reading;
        let escape = self.source.peek(1)?;
        match escape {
            'b' | 'B' => {
                self.source.at += 2;
                // `regress` reads a quantifier of it
                return self
                    .quantifier()?
                    .is_none()
                    .then(|| (format!(r"\{escape}"), Part::EMPTY));
            }
            'd' | 'D' | 's' | 'S' | 'w' | 'W' => {
                self.source.at += 2;
                return Some((format!(r"\{escape}"), Part::CHARACTER));
            }
            // `regress` does not take the longest string of a property first, but in a class
            'p' | 'P' if sets => return Set::read_property(&mut self.source).map(|set| set.write(ignores_case)),
            'p' | 'P' if unicode => {
                let (name, _) = self.source.property()?;
                return Some((format!(r"\{escape}{name}"), Part::CHARACTER));
            }
            'k' if unicode || self.outline.has_names => {
                self.source.at += 2;
                if !self.source.takes("<") {
                    return None;
                }
                let name = self.group_name()?;
                let is_open = self.open.iter().any(|(_, open)| open.as_ref() == Some(&name));
                return Some((back_reference(&format!("k<{name}>"), is_open), Part::EMPTY));
            }
            '1'..='9' => {
                let length = self.source.count(1, |c| c.is_ascii_digit());
                let digits: String = (1..=length).filter_map(|ahead| self.source.peek(ahead)).collect();
                let number = digits.parse().unwrap_or(usize::MAX);
                if unicode || number <= self.outline.capture_count {
                    self.source.at += 1 + length;
                    let is_open = self.open.iter().any(|&(open, _)| open == number);
                    return Some((back_reference(&digits, is_open), Part::EMPTY));
                }
            }
            _ => {}
        }
        let value = self.character_escape(false)?;
        Some((self.character(value), Part::CHARACTER))
    }

    /// The character that an escape stands for.
    ///
    /// @see <https://tc39.es/ecma262/multipage/text-processing.html#prod-CharacterEscape>
    fn character_escape(&mut self, in_class: bool) -> Option<u32> {
        let unicode = self.reading.unicode;
        if let Some((value, length)) = self.source.unicode_escape(unicode) {
            self.source.at += length;
            return Some(value);
        }
        let escape = self.source.peek(1)?;
        let is_control = |c: char| c.is_ascii_alphabetic() || in_class && !unicode && (c.is_ascii_digit() || c == '_');
        let (value, length) = match escape {
            't' => (0x09, 2),
            'n' => (0x0A, 2),
            'v' => (0x0B, 2),
            'f' => (0x0C, 2),
            'r' => (0x0D, 2),
            'b' if in_class => (0x08, 2),
            '-' if in_class => (u32::from('-'), 2),
            'c' => match self.source.peek(2).filter(|&c| is_control(c)) {
                Some(control) => (u32::from(control) % 32, 3),
                None if unicode => return None,
                // The backslash is itself
                None => (u32::from('\\'), 1),
            },
            'x' if self.source.hexadecimal(2, 2).is_some() => (self.source.hexadecimal(2, 2)?, 4),
            '0' if unicode => (!self.source.peek(2).is_some_and(|c| c.is_ascii_digit())).then_some((0, 2))?,
            '0'..='7' if !unicode => {
                let most = if escape <= '3' { 3 } else { 2 };
                let count = self.source.count(1, |c| c.is_digit(8)).min(most);
                let digits = (1..=count).filter_map(|ahead| self.source.peek(ahead)?.to_digit(8));
                (digits.fold(0, |value, digit| value * 8 + digit), 1 + count)
            }
            'k' if self.outline.has_names => return None,
            _ if unicode && !r"^$\.*+?()[]{}|/".contains(escape) => return None,
            // The character itself, which may be half of one
            _ => (self.source.characters[self.source.at + 1], 2),
        };
        self.source.at += length;
        Some(value)
    }

    /// A class without the `v` flag.
    fn class(&mut self, ignores_case: bool) -> Option<String> {
        self.source.at += 1;
        let mut text = String::from(if self.source.takes("^") { "[^" } else { "[" });
        while !self.source.takes("]") {
            let start = self.class_atom(ignores_case)?;
            if !self.source.is_next(0, "-") || self.source.is_next(1, "]") {
                self.push_class_atom(&mut text, start);
                continue;
            }
            self.source.at += 1;
            let end = self.class_atom(ignores_case)?;
            match (start, end) {
                (ClassAtom::Character(start), ClassAtom::Character(end)) => {
                    if start > end {
                        return None;
                    }
                    push_ranges(&mut text, &self.text.ranges(start, end));
                }
                _ if self.reading.unicode => return None,
                // The hyphen of `[a-\d]` is itself
                (start, end) => {
                    self.push_class_atom(&mut text, start);
                    push_character(&mut text, '-');
                    self.push_class_atom(&mut text, end);
                }
            }
        }
        text.push(']');
        Some(text)
    }

    fn class_atom(&mut self, ignores_case: bool) -> Option<ClassAtom> {
        if self.source.peek(0)? != '\\' {
            self.source.at += 1;
            return Some(ClassAtom::Character(self.source.characters[self.source.at - 1]));
        }
        Some(match self.source.peek(1)? {
            'W' if ignores_case => {
                self.source.at += 2;
                ClassAtom::Escape(self.not_word())
            }
            escape @ ('d' | 'D' | 's' | 'S' | 'w' | 'W') => {
                self.source.at += 2;
                ClassAtom::Escape(format!(r"\{escape}"))
            }
            escape @ ('p' | 'P') if self.reading.unicode => {
                let (name, _) = self.source.property()?;
                ClassAtom::Escape(format!(r"\{escape}{name}"))
            }
            _ => ClassAtom::Character(self.character_escape(true)?),
        })
    }

    fn push_class_atom(&self, text: &mut String, atom: ClassAtom) {
        match atom {
            ClassAtom::Character(character) => push_ranges(text, &self.text.ranges(character, character)),
            ClassAtom::Escape(escape) => text.push_str(&escape),
        }
    }

    /// `\W` in a class with the `i` flag. `regress` adds the letters that what is in it folds into (`ſ`). With the `u`
    /// flag, what folds into ASCII is a character of a word.
    fn not_word(&self) -> String {
        let mut text = NOT_WORD.to_owned();
        if self.reading.unicode {
            push_ranges(
                &mut text,
                &[(0x80, 0x17E), (0x180, 0x2129), (0x212B, u32::from(char::MAX))],
            );
        } else {
            push_ranges(&mut text, &self.text.ranges(0x80, 0xFFFF));
        }
        text
    }
}

/// The alternatives of a group, in groups of a few of them: `regress` nests each one in the one before it, and goes
/// through them by a recursion that some ten thousands overflow the stack with.
fn join(mut alternatives: Vec<String>) -> String {
    while alternatives.len() > MAX_ALTERNATIVES {
        alternatives = alternatives
            .chunks(MAX_ALTERNATIVES)
            .map(|some| format!("(?:{})", some.join("|")))
            .collect();
    }
    alternatives.join("|")
}

/// A reference to a group. In the group itself it is empty, as the group has matched nothing yet, which `regress` does
/// not see where the group has been left by backtracking.
fn back_reference(reference: &str, is_open: bool) -> String {
    if is_open {
        "(?:)".to_owned()
    } else {
        format!(r"(?:\{reference})")
    }
}

fn push_character(text: &mut String, character: char) {
    if character.is_ascii() && !character.is_ascii_alphanumeric() {
        // Writing to a string does not fail
        let _ = write!(text, r"\x{:02X}", u32::from(character));
    } else {
        text.push(character);
    }
}

fn push_ranges(text: &mut String, ranges: &[(u32, u32)]) {
    for &(start, end) in ranges {
        let (Some(first), Some(last)) = (char::from_u32(start), char::from_u32(end)) else {
            continue;
        };
        push_character(text, first);
        if start < end {
            text.push('-');
            push_character(text, last);
        }
    }
}
