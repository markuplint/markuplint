//! A class of the `v` flag, and what `regress` is given for it.
//!
//! `regress` takes the characters together as they are written, and adds the other cases to the result. JavaScript folds
//! the case of each operand first, which is not the same for what a negated operand or an operation leaves out. Such a
//! class is written as questions about one character: `[a&&[^b]]` is `(?=[a])[^b]`.
//!
//! @see <https://tc39.es/ecma262/multipage/text-processing.html#sec-compiletocharset>

use std::fmt::Write as _;

use super::{Part, Source, join, push_character};
use crate::js_string::SURROGATES;

/// How deep classes are read in one another, which is as deep as `regress` reads.
const MAX_DEPTH: usize = 256;

/// What is reserved when it is doubled (`[a&&b]`, `[!!]`).
///
/// @see <https://tc39.es/ecma262/multipage/text-processing.html#prod-ClassSetReservedDoublePunctuator>
const DOUBLE_PUNCTUATION: &str = "&!#$%*+,.:;<=>?@^`~";

/// What a backslash makes a character of itself: `SyntaxCharacter`, `/` and `ClassSetReservedPunctuator`.
const ESCAPED_PUNCTUATION: &str = r"^$\.*+?()[]{}|/&-!#%,:;<=>@`~";

/// The properties of strings. (The name of another one is judged by `regress`.)
///
/// @see <https://tc39.es/ecma262/multipage/text-processing.html#table-binary-unicode-properties-of-strings>
const PROPERTIES_OF_STRINGS: [&str; 7] = [
    "{Basic_Emoji}",
    "{Emoji_Keycap_Sequence}",
    "{RGI_Emoji}",
    "{RGI_Emoji_Flag_Sequence}",
    "{RGI_Emoji_Modifier_Sequence}",
    "{RGI_Emoji_Tag_Sequence}",
    "{RGI_Emoji_ZWJ_Sequence}",
];

pub(super) struct Set {
    is_negated: bool,
    operation: Operation,
    operands: Vec<Operand>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Operation {
    Union,
    Intersection,
    Subtraction,
}

enum Operand {
    Range(u32, u32),
    /// `\d`, `\D`, `\s`, `\S`, `\w` or `\W`
    Escape(char),
    Property {
        /// With its braces.
        name: String,
        is_negated: bool,
    },
    Strings(Vec<Vec<u32>>),
    Set(Set),
}

impl Set {
    /// Reads a class from its `[` on.
    pub fn read(source: &mut Source) -> Option<Self> {
        source.at += 1;
        Self::read_contents(source, 1)
    }

    /// `\p{…}` or `\P{…}` outside a class, as the class of it.
    pub fn read_property(source: &mut Source) -> Option<Self> {
        Some(Self {
            is_negated: false,
            operation: Operation::Union,
            operands: vec![Operand::read_property(source)?],
        })
    }

    fn read_contents(source: &mut Source, depth: usize) -> Option<Self> {
        if depth > MAX_DEPTH {
            return None;
        }
        let mut set = Self {
            is_negated: source.takes("^"),
            operation: Operation::Union,
            operands: Vec::new(),
        };
        while !source.takes("]") {
            if set.operands.len() == 1 && set.operation == Operation::Union {
                for (operator, operation) in [("&&", Operation::Intersection), ("--", Operation::Subtraction)] {
                    if source.is_next(0, operator) {
                        set.operation = operation;
                    }
                }
            }
            match set.operation {
                Operation::Union => {}
                Operation::Intersection if source.takes("&&") && !source.is_next(0, "&") => {}
                Operation::Subtraction if source.takes("--") => {}
                _ => return None,
            }
            let mut operand = Operand::read(source, depth)?;
            if let Operand::Range(start, end) = &mut operand
                && set.operation == Operation::Union
                && !source.is_next(0, "--")
                && source.takes("-")
            {
                *end = read_character(source)?;
                if *start > *end {
                    return None;
                }
                // A range is no operand of an operator
                if set.operands.is_empty() && (source.is_next(0, "&&") || source.is_next(0, "--")) {
                    return None;
                }
            }
            set.operands.push(operand);
        }
        // A negated class cannot have what is not one character
        (!set.is_negated || !set.contents_may_have_strings()).then_some(set)
    }

    /// @see <https://tc39.es/ecma262/multipage/text-processing.html#sec-static-semantics-maycontainstrings>
    fn may_have_strings(&self) -> bool {
        !self.is_negated && self.contents_may_have_strings()
    }

    fn contents_may_have_strings(&self) -> bool {
        let mut operands = self.operands.iter().map(Operand::may_have_strings);
        match self.operation {
            Operation::Union => operands.any(|may| may),
            Operation::Intersection => operands.all(|may| may),
            Operation::Subtraction => operands.next().unwrap_or_default(),
        }
    }

    /// What `regress` is given.
    pub fn write(&self, ignores_case: bool) -> (String, Part) {
        let has_strings = self.may_have_strings();
        let part = Part {
            has_choice: has_strings,
            ..Part::CHARACTER
        };
        if self.is_read_alike(ignores_case, None) {
            return (self.text(), part);
        }
        let single = self.single(ignores_case).text();
        if !has_strings {
            return (single, part);
        }
        // The longest one first
        let Strings { mut listed, others } = self.strings(ignores_case);
        listed.sort_by(|a, b| b.len().cmp(&a.len()).then_with(|| a.cmp(b)));
        listed.dedup();
        let may_be_empty = listed.pop_if(|string| string.is_empty()).is_some();
        let mut alternatives = if others.is_empty() {
            listed.iter().filter_map(|string| literal(string)).collect()
        } else {
            vec![format!(r"[[{others}{}]--\p{{Any}}]", list(&listed))]
        };
        alternatives.push(single);
        if may_be_empty {
            alternatives.push(String::new());
        }
        (format!("(?:{})", join(alternatives)), Part { may_be_empty, ..part })
    }

    /// Whether `regress` finds what JavaScript does in the class as it is. `is_in_negated` is that of the class that
    /// this one is in.
    fn is_read_alike(&self, ignores_case: bool, is_in_negated: Option<bool>) -> bool {
        let is_negated = self.is_negated || is_in_negated == Some(true);
        let leaves_out = self.is_negated && is_in_negated.is_some() || self.operation != Operation::Union;
        !(ignores_case && leaves_out)
            && self.operands.iter().all(|operand| match operand {
                Operand::Range(..) => true,
                Operand::Escape(escape) => !(ignores_case && *escape == 'W'),
                Operand::Property { is_negated: true, .. } => !ignores_case,
                Operand::Property { .. } => !(is_negated && operand.may_have_strings()),
                // `regress` loses the empty one, and reads one forwards in a lookbehind with the `i` flag
                Operand::Strings(_) => false,
                Operand::Set(set) => set.is_read_alike(ignores_case, Some(is_negated)),
            })
    }

    fn text(&self) -> String {
        let separator = match self.operation {
            Operation::Union => "",
            Operation::Intersection => "&&",
            Operation::Subtraction => "--",
        };
        let operands: Vec<String> = self.operands.iter().map(Operand::text).collect();
        let negation = if self.is_negated { "^" } else { "" };
        format!("[{negation}{}]", operands.join(separator))
    }

    fn single(&self, ignores_case: bool) -> Single {
        let mut operands: Vec<Single> = self
            .operands
            .iter()
            .map(|operand| operand.single(ignores_case))
            .collect();
        let contents = match self.operation {
            Operation::Union => Single::any(operands),
            Operation::Intersection => Single::All(operands),
            Operation::Subtraction => {
                for operand in operands.iter_mut().skip(1) {
                    *operand = Single::not(std::mem::replace(operand, Single::Listed(String::new())));
                }
                Single::All(operands)
            }
        };
        if self.is_negated {
            Single::not(contents)
        } else {
            contents
        }
    }

    /// The strings of more or less than one character.
    fn strings(&self, ignores_case: bool) -> Strings {
        let mut operands = self.operands.iter().map(|operand| operand.strings(ignores_case));
        let mut strings = operands.next().unwrap_or_default();
        for operand in operands {
            if self.operation == Operation::Union {
                strings.listed.extend(operand.listed);
                strings.others.push_str(&operand.others);
                continue;
            }
            let is_kept = self.operation == Operation::Intersection;
            if strings.others.is_empty() && operand.others.is_empty() {
                strings
                    .listed
                    .retain(|string| operand.listed.contains(string) == is_kept);
                continue;
            }
            // Only `regress` knows the strings of a property, none of which is empty
            let is_empty = |strings: &Strings| strings.listed.iter().any(Vec::is_empty);
            let may_be_empty = is_empty(&strings) && is_empty(&operand) == is_kept;
            let operator = if is_kept { "&&" } else { "--" };
            strings = Strings {
                listed: may_be_empty.then(Vec::new).into_iter().collect(),
                others: format!("[{}{operator}{}]", strings.text(), operand.text()),
            };
        }
        if self.is_negated { Strings::default() } else { strings }
    }
}

impl Operand {
    fn read(source: &mut Source, depth: usize) -> Option<Self> {
        if source.takes("[") {
            return Set::read_contents(source, depth + 1).map(Self::Set);
        }
        if source.is_next(0, r"\") {
            match source.peek(1)? {
                escape @ ('d' | 'D' | 's' | 'S' | 'w' | 'W') => {
                    source.at += 2;
                    return Some(Self::Escape(escape));
                }
                'p' | 'P' => return Self::read_property(source),
                'q' => {
                    source.at += 2;
                    return Self::read_strings(source);
                }
                _ => {}
            }
        }
        let character = read_character(source)?;
        Some(Self::Range(character, character))
    }

    fn read_property(source: &mut Source) -> Option<Self> {
        let (name, is_negated) = source.property()?;
        let is_of_strings = PROPERTIES_OF_STRINGS.contains(&name.as_str());
        (!(is_negated && is_of_strings)).then_some(Self::Property { name, is_negated })
    }

    fn read_strings(source: &mut Source) -> Option<Self> {
        if !source.takes("{") {
            return None;
        }
        let mut strings = vec![Vec::new()];
        while !source.takes("}") {
            if source.takes("|") {
                strings.push(Vec::new());
            } else {
                let character = read_character(source)?;
                strings.last_mut()?.push(character);
            }
        }
        Some(Self::Strings(strings))
    }

    fn may_have_strings(&self) -> bool {
        match self {
            Self::Range(..) | Self::Escape(_) => false,
            Self::Property { name, .. } => PROPERTIES_OF_STRINGS.contains(&name.as_str()),
            Self::Strings(strings) => strings.iter().any(|string| string.len() != 1),
            Self::Set(set) => set.may_have_strings(),
        }
    }

    fn text(&self) -> String {
        match self {
            Self::Range(start, end) => range(*start, *end),
            Self::Escape(escape) => format!(r"\{escape}"),
            Self::Property { name, is_negated } => format!(r"\{}{name}", if *is_negated { 'P' } else { 'p' }),
            Self::Strings(strings) => list(strings),
            Self::Set(set) => set.text(),
        }
    }

    fn single(&self, ignores_case: bool) -> Single {
        match self {
            Self::Escape('W') => Single::not(Single::Listed(r"\w".to_owned())),
            Self::Property { name, is_negated: true } => Single::not(Single::Listed(format!(r"\p{name}"))),
            Self::Property { name, .. } if self.may_have_strings() => Single::OfStrings(name.clone()),
            Self::Strings(strings) => {
                let characters = strings.iter().filter(|string| string.len() == 1).flatten();
                Single::Listed(characters.map(|&character| range(character, character)).collect())
            }
            Self::Set(set) => set.single(ignores_case),
            Self::Range(..) | Self::Escape(_) | Self::Property { .. } => Single::Listed(self.text()),
        }
    }

    fn strings(&self, ignores_case: bool) -> Strings {
        match self {
            Self::Set(set) => set.strings(ignores_case),
            Self::Strings(strings) => {
                let fold = |character: &u32| if ignores_case { fold(*character) } else { *character };
                Strings {
                    listed: strings
                        .iter()
                        .filter(|string| string.len() != 1)
                        .map(|string| string.iter().map(fold).collect())
                        .collect(),
                    others: String::new(),
                }
            }
            _ if self.may_have_strings() => Strings {
                listed: Vec::new(),
                others: self.text(),
            },
            _ => Strings::default(),
        }
    }
}

/// The strings of a class.
#[derive(Default)]
struct Strings {
    /// With the `i` flag, the case of each is folded.
    listed: Vec<Vec<u32>>,
    /// Those of properties, as they are written in a class. Some may be one character.
    others: String,
}

impl Strings {
    fn text(&self) -> String {
        format!("[{}{}]", self.others, list(&self.listed))
    }
}

/// A question about one character.
enum Single {
    /// Whether it is one of these, as they are written in a class.
    Listed(String),
    /// Whether it is a string of a property.
    OfStrings(String),
    Not(Box<Self>),
    All(Vec<Self>),
    Any(Vec<Self>),
}

impl Single {
    fn not(question: Self) -> Self {
        Self::Not(Box::new(question))
    }

    /// Lists what can be in one list.
    fn any(questions: Vec<Self>) -> Self {
        let mut all_listed = String::new();
        let mut others = Vec::new();
        for question in questions {
            match question {
                Self::Listed(listed) => all_listed.push_str(&listed),
                other => others.push(other),
            }
        }
        if others.is_empty() {
            return Self::Listed(all_listed);
        }
        if !all_listed.is_empty() {
            others.insert(0, Self::Listed(all_listed));
        }
        Self::Any(others)
    }

    /// What matches the character, or nothing.
    fn text(&self) -> String {
        match self {
            Self::Listed(listed) => format!("[{listed}]"),
            Self::OfStrings(name) => format!(r"[\p{name}&&\p{{Any}}]"),
            Self::Not(question) => match &**question {
                Self::Listed(listed) => format!("[^{listed}]"),
                question => format!("(?:(?!{})[^])", question.text()),
            },
            Self::All(questions) => {
                let mut text = String::from("(?:");
                for question in questions {
                    // Writing to a string does not fail
                    let _ = write!(text, "(?={})", question.text());
                }
                text + "[^])"
            }
            // An alternative after another that has matched the character is no other way to match it
            Self::Any(questions) => format!("(?:(?={})[^])", join(questions.iter().map(Self::text).collect())),
        }
    }
}

/// `ClassSetCharacter`
///
/// @see <https://tc39.es/ecma262/multipage/text-processing.html#prod-ClassSetCharacter>
fn read_character(source: &mut Source) -> Option<u32> {
    let character = source.peek(0)?;
    if character != '\\' {
        let is_reserved = r"()[]{}/-|".contains(character)
            || DOUBLE_PUNCTUATION.contains(character) && source.peek(1) == Some(character);
        source.at += 1;
        return (!is_reserved).then_some(u32::from(character));
    }
    if let Some((value, length)) = source.unicode_escape(true) {
        source.at += length;
        return Some(value);
    }
    let escape = source.peek(1)?;
    let (value, length) = match escape {
        'b' => (0x08, 2),
        't' => (0x09, 2),
        'n' => (0x0A, 2),
        'v' => (0x0B, 2),
        'f' => (0x0C, 2),
        'r' => (0x0D, 2),
        '0' if !source.peek(2).is_some_and(|c| c.is_ascii_digit()) => (0, 2),
        'c' => (u32::from(source.peek(2).filter(char::is_ascii_alphabetic)?) % 32, 3),
        'x' => (source.hexadecimal(2, 2)?, 4),
        _ if ESCAPED_PUNCTUATION.contains(escape) => (u32::from(escape), 2),
        _ => return None,
    };
    source.at += length;
    Some(value)
}

/// A range as it is written in a class. No text has half of a character.
fn range(start: u32, end: u32) -> String {
    let start = if SURROGATES.contains(&start) {
        SURROGATES.end() + 1
    } else {
        start
    };
    let end = if SURROGATES.contains(&end) {
        SURROGATES.start() - 1
    } else {
        end
    };
    match start.cmp(&end) {
        std::cmp::Ordering::Less => format!(r"\u{{{start:X}}}-\u{{{end:X}}}"),
        std::cmp::Ordering::Equal => format!(r"\u{{{start:X}}}"),
        std::cmp::Ordering::Greater => "[]".to_owned(),
    }
}

/// `\q{…}`
fn list(strings: &[Vec<u32>]) -> String {
    let strings: Vec<String> = strings
        .iter()
        .filter(|string| !has_half(string))
        .map(|string| string.iter().map(|&character| range(character, character)).collect())
        .collect();
    format!(r"\q{{{}}}", strings.join("|"))
}

/// A string outside a class.
fn literal(string: &[u32]) -> Option<String> {
    let mut text = String::new();
    for &character in string {
        push_character(&mut text, char::from_u32(character)?);
    }
    Some(text)
}

fn has_half(string: &[u32]) -> bool {
    string.iter().any(|character| SURROGATES.contains(character))
}

/// One of the characters that differ in case only, the same one for each of them. The upper case comes first, as two lower
/// cases may have the same one (`σ` and `ς`). `ı` is the only one that is no case of its upper case, `I`.
fn fold(character: u32) -> u32 {
    fn only(mut characters: impl Iterator<Item = char>) -> Option<char> {
        characters.next().filter(|_| characters.next().is_none())
    }
    let Some(character) = char::from_u32(character).filter(|&character| character != 'ı') else {
        return character;
    };
    let upper = only(character.to_uppercase()).unwrap_or(character);
    u32::from(only(upper.to_lowercase()).unwrap_or(upper))
}
