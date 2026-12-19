//! Port of `packages/@markuplint/types/src/w3c/check-smil-timing.ts`: the value grammars of the
//! SVG animation timing attributes, which SVG Animations takes from SMIL Animation. They are EBNF,
//! not the CSS Value Definition Syntax, so a quoted string of them (`"indefinite"`, the metrics `h`,
//! `min`, `s` and `ms`) is matched exactly, with no case folding.
//!
//! > Except for any SVG-specific rules explicitly mentioned in this specification, the normative
//! > definition for this attribute is the SMIL Animation specification.
//!
//! @see <https://w3c.github.io/svgwg/specs/animations/#BeginAttribute>
//!
//! The steps of SMIL Animation's "Parsing timing specifiers" are paraphrased, not quoted, in the
//! comments below: the heading of that part of the page has no id that a citation could name.
//! @see <https://www.w3.org/TR/smil-animation/#:~:text=Parsing%20timing%20specifiers>
//!
//! Offsets are byte offsets in the value, as every [`Token`] of this crate has.

use std::rc::Rc;

use crate::check::types::{CheckResult, Expect, ExpectType, Reason, UnmatchedOpts, UnmatchedResult, matched};
use crate::token::Token;

/// > S ::= (#x20 | #x9 | #xD | #xA)*
///
/// The note beside it adds the form feed, which is taken here so that a value that the note makes
/// valid is not reported:
///
/// > Align with whitespace used in CSS and SVG, adding #xC to S.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax>
fn is_s(b: u8) -> bool {
    matches!(b, b'\t' | b'\n' | 0x0C | b'\r' | b' ')
}

fn common(value: &str) -> Expect {
    Expect {
        type_: ExpectType::Common,
        value: value.to_owned(),
    }
}

fn constant(value: &str) -> Expect {
    Expect {
        type_: ExpectType::Const,
        value: value.to_owned(),
    }
}

const CLOCK_VALUE: &str = "a clock value";
const ID_OR_EVENT: &str = "an ID or an event name without white space";
const ITERATION: &str = "an iteration (digits)";
const WALLCLOCK: &str = "a date and time of wallclock";
const ACCESS_KEY: &str = "a single character";
const TIMING_VALUE: &str = "a timing value";
const OFFSET_AFTER_REFERENCE: &str =
    "a clock value (a \"+\" or \"-\" ends an ID or an event name and starts an offset)";

/// A part of the attribute value: `value` is the part, `offset` where it starts in `original`.
#[derive(Clone)]
struct Part<'a> {
    value: &'a str,
    offset: usize,
    original: &'a Rc<str>,
}

impl<'a> Part<'a> {
    fn slice(&self, start: usize, end: Option<usize>) -> Part<'a> {
        let end = end.unwrap_or(self.value.len()).min(self.value.len());
        let start = start.min(end);
        Part {
            value: &self.value[start..end],
            offset: self.offset + start,
            original: self.original,
        }
    }

    fn rest(&self, start: usize) -> Part<'a> {
        self.slice(start, None)
    }
}

type SmilResult = Option<UnmatchedResult>;

fn fail(p: &Part<'_>, reason: Reason, expects: Option<Vec<Expect>>) -> UnmatchedResult {
    Token::new(p.value, p.offset, Rc::clone(p.original), &[]).unmatched(
        Some(reason),
        UnmatchedOpts {
            expects,
            ..UnmatchedOpts::default()
        },
    )
}

fn leading_s(value: &str) -> usize {
    value.bytes().take_while(|b| is_s(*b)).count()
}

fn trim_s<'a>(p: &Part<'a>) -> Part<'a> {
    let leading = leading_s(p.value);
    let trailing = p.value.bytes().rev().take_while(|b| is_s(*b)).count();
    p.slice(leading, Some(leading.max(p.value.len() - trailing)))
}

fn digits(value: &str) -> usize {
    value.bytes().take_while(u8::is_ascii_digit).count()
}

/// `\d+(?:\.\d+)?` at the start of `value`: its length, or 0.
fn number_prefix(value: &str) -> usize {
    let int = digits(value);
    if int == 0 {
        return 0;
    }
    let rest = &value[int..];
    if let Some(after_dot) = rest.strip_prefix('.') {
        let fraction = digits(after_dot);
        if fraction > 0 {
            return int + 1 + fraction;
        }
    }
    int
}

/// > Metric ::= "h" | "min" | "s" | "ms"
fn is_metric(value: &str) -> bool {
    matches!(value, "h" | "min" | "s" | "ms")
}

/// > Timecount-val ::= Timecount ("." Fraction)? (Metric)?
fn is_timecount(value: &str) -> bool {
    let number = number_prefix(value);
    number > 0 && (number == value.len() || is_metric(&value[number..]))
}

/// The groups of a Full-clock-val or a Partial-clock-val at the start of a value: the ranges of its
/// Hours (only in a full one), Minutes and Seconds, and the length of the match.
///
/// > Full-clock-val ::= Hours ":" Minutes ":" Seconds ("." Fraction)?
///
/// > Partial-clock-val ::= Minutes ":" Seconds ("." Fraction)?
struct ClockMatch {
    hours: Option<(usize, usize)>,
    minutes: (usize, usize),
    seconds: (usize, usize),
    fraction: Option<(usize, usize)>,
    len: usize,
}

/// `(\d{2})` at `at`: whether two digits are there.
fn two_digits(value: &str, at: usize) -> bool {
    value.len() >= at + 2 && value.as_bytes()[at..at + 2].iter().all(u8::is_ascii_digit)
}

/// `(?:\.\d+)?` at `at`: the range of the digits of the fraction.
fn fraction_at(value: &str, at: usize) -> Option<(usize, usize)> {
    if value.as_bytes().get(at) != Some(&b'.') {
        return None;
    }
    let n = digits(&value[at + 1..]);
    (n > 0).then_some((at + 1, at + 1 + n))
}

/// JS `/^(\d+):(\d{2}):(\d{2})(?:\.\d+)?/` then `/^(\d{2}):(\d{2})(?:\.\d+)?/`.
fn match_clock(value: &str) -> Option<ClockMatch> {
    let full = || {
        let hours = digits(value);
        if hours == 0 || value.as_bytes().get(hours) != Some(&b':') {
            return None;
        }
        let m = hours + 1;
        if !two_digits(value, m) || value.as_bytes().get(m + 2) != Some(&b':') {
            return None;
        }
        let s = m + 3;
        if !two_digits(value, s) {
            return None;
        }
        let fraction = fraction_at(value, s + 2);
        Some(ClockMatch {
            hours: Some((0, hours)),
            minutes: (m, m + 2),
            seconds: (s, s + 2),
            len: fraction.map_or(s + 2, |(_, end)| end),
            fraction,
        })
    };
    let partial = || {
        if !two_digits(value, 0) || value.as_bytes().get(2) != Some(&b':') || !two_digits(value, 3) {
            return None;
        }
        let fraction = fraction_at(value, 5);
        Some(ClockMatch {
            hours: None,
            minutes: (0, 2),
            seconds: (3, 5),
            len: fraction.map_or(5, |(_, end)| end),
            fraction,
        })
    };
    full().or_else(partial)
}

/// > Minutes ::= 2DIGIT; range from 00 to 59
///
/// > Seconds ::= 2DIGIT; range from 00 to 59
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax>
const MINUTES_OR_SECONDS_MAX: u32 = 59;

/// Checks a Clock-value that has no white space around it. With `positive`, a value of 0 is out of
/// range.
///
/// > Clock-val ::= Full-clock-val | Partial-clock-val | Timecount-val
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax>
fn check_clock(p: &Part<'_>, positive: bool) -> SmilResult {
    if p.value.is_empty() {
        return Some(fail(p, Reason::EmptyToken, Some(vec![common(CLOCK_VALUE)])));
    }
    if !p.value.as_bytes()[0].is_ascii_digit() {
        return Some(fail(p, Reason::UnexpectedToken, Some(vec![common(CLOCK_VALUE)])));
    }

    let int = digits(p.value);
    if p.value.as_bytes().get(int) == Some(&b':') {
        let Some(clock) = match_clock(p.value) else {
            return Some(fail(p, Reason::UnexpectedToken, Some(vec![common(CLOCK_VALUE)])));
        };
        // The last two groups are Minutes and Seconds
        for (start, end) in [clock.minutes, clock.seconds] {
            let n: u32 = p.value[start..end].parse().unwrap_or(0);
            if n > MINUTES_OR_SECONDS_MAX {
                return Some(fail(
                    &p.slice(start, Some(end)),
                    Reason::OutOfRange,
                    Some(vec![common("00 to 59")]),
                ));
            }
        }
        if clock.len < p.value.len() {
            return Some(fail(&p.rest(clock.len), Reason::UnexpectedToken, None));
        }
    } else if !is_timecount(p.value) {
        let number = number_prefix(p.value);
        // Letters right after the number are a metric that is not one; anything else is not part
        // of a clock value
        let letters = p.value[number..].bytes().take_while(u8::is_ascii_alphabetic).count();
        if letters > 0 && !is_metric(&p.value[number..number + letters]) {
            return Some(fail(
                &p.slice(number, Some(number + letters)),
                Reason::UnexpectedToken,
                Some(vec![common("a metric (h, min, s or ms)")]),
            ));
        }
        return Some(fail(&p.rest(number + letters), Reason::UnexpectedToken, None));
    }

    if positive {
        let without_metric = p.value.trim_end_matches(|c: char| c.is_ascii_lowercase());
        if !without_metric.bytes().any(|b| (b'1'..=b'9').contains(&b)) {
            return Some(fail(
                p,
                Reason::OutOfRange,
                Some(vec![common("a clock value greater than 0")]),
            ));
        }
    }
    None
}

/// > offset-value ::= ( S? "+" | "-" S? )? ( Clock-value )
///
/// Also the offset that follows a syncbase, an event, a repeat or an accessKey value
/// (`( S? ("+"|"-") S? Clock-value )?`), whose white space before the sign has been trimmed.
/// White space is allowed on both sides of either sign, as SMIL Animation says in prose:
///
/// > White space will be ignored before and after a "+" or "-" for a clock value.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax>
/// @see <https://www.w3.org/TR/smil-animation/#Timing-SyncbaseValueSyntax>
fn check_offset(p: &Part<'_>) -> SmilResult {
    let mut rest = p.clone();
    if rest.value.starts_with('+') || rest.value.starts_with('-') {
        rest = rest.rest(1);
        rest = rest.rest(leading_s(rest.value));
    }
    check_clock(&rest, false)
}

/// The characters `\.` are an escaped dot, which is part of the ID or the event name: SMIL
/// Animation lets a backslash escape the dot separator in an ID and in an event name.
fn unescaped_dots(value: &str) -> Vec<usize> {
    let bytes = value.as_bytes();
    let mut dots = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\\' {
            i += 2;
            continue;
        }
        // The iteration of a repeat value is digits; a dot in it is not a separator, and
        // `check_repeat` reports it
        if value[i..].starts_with("repeat(") {
            match value[i..].find(')') {
                Some(close) => i += close + 1,
                None => i = bytes.len(),
            }
            continue;
        }
        if bytes[i] == b'.' {
            dots.push(i);
        }
        i += 1;
    }
    dots
}

/// The first sign that a backslash does not escape. SMIL Animation names only the escaped dot, but
/// an ID with a `-` can then be referred to only with the escape, so an escaped sign is taken as
/// part of the ID rather than reported.
fn first_unescaped_sign(value: &str) -> Option<usize> {
    let bytes = value.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\\' {
            i += 2;
            continue;
        }
        if bytes[i] == b'+' || bytes[i] == b'-' {
            return Some(i);
        }
        i += 1;
    }
    None
}

/// > repeat-value ::= ( Id-value "." )? "repeat(" integer ")" ( S? ("+"|"-") S? Clock-value )?
///
/// SVG Animations writes `integer`; SMIL Animation, the normative definition, gives the iteration
/// as digits, which a count of repeats is:
///
/// > iteration ::= DIGIT+
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax>
/// @see <https://www.w3.org/TR/smil-animation/#Timing-RepeatValueSyntax>
fn check_repeat(p: &Part<'_>) -> SmilResult {
    let args = p.rest("repeat(".len());
    let Some(close) = args.value.find(')') else {
        return Some(fail(
            &args.rest(args.value.len()),
            Reason::MissingToken,
            Some(vec![constant(")")]),
        ));
    };
    let iteration = args.slice(0, Some(close));
    if iteration.value.is_empty() {
        return Some(fail(&iteration, Reason::EmptyToken, Some(vec![common(ITERATION)])));
    }
    if !iteration.value.bytes().all(|b| b.is_ascii_digit()) {
        return Some(fail(&iteration, Reason::UnexpectedToken, Some(vec![common(ITERATION)])));
    }
    if close + 1 < args.value.len() {
        return Some(fail(&args.rest(close + 1), Reason::UnexpectedToken, None));
    }
    None
}

/// An ID or an event name. Only its shape is checked: it is not empty. White space in it is
/// reported before (`check_reference`):
///
/// > No embedded white space is allowed between a syncbase element and a time-symbol.
///
/// > No embedded white space is allowed between an eventbase element and an event-symbol.
///
/// @see <https://www.w3.org/TR/smil-animation/#Timing-SyncbaseValueSyntax>
/// @see <https://www.w3.org/TR/smil-animation/#Timing-EventValueSyntax>
fn check_name(p: &Part<'_>) -> SmilResult {
    if p.value.is_empty() {
        return Some(fail(p, Reason::EmptyToken, Some(vec![common(ID_OR_EVENT)])));
    }
    None
}

/// The syncbase, event and repeat values, by the steps of SMIL Animation: a token with no unescaped
/// dot is an event value on the default eventbase; one that ends with `.begin` or `.end` is a
/// syncbase value; any other is an event value with an eventbase, whose event name may start with
/// an escaping backslash, which is removed.
fn check_reference(token: &Part<'_>) -> SmilResult {
    if let Some(space) = token.value.bytes().position(is_s) {
        return Some(fail(
            &token.rest(space),
            Reason::UnexpectedToken,
            Some(vec![common(ID_OR_EVENT)]),
        ));
    }

    // A name that the backslash escapes is not a keyword: `\repeat(x)` is an event name, not a
    // repeat value
    let escaped = token.value.starts_with('\\');
    let name = if escaped { token.rest(1) } else { token.clone() };
    let dots = unescaped_dots(name.value);

    let Some(&last) = dots.last() else {
        return if !escaped && name.value.starts_with("repeat(") {
            check_repeat(&name)
        } else {
            check_name(&name)
        };
    };
    let symbol = &name.value[last + 1..];
    if symbol == "begin" || symbol == "end" {
        return check_name(&name.slice(0, Some(last)));
    }

    let first = dots[0];
    if let Some(id) = check_name(&name.slice(0, Some(first))) {
        return Some(id);
    }
    let event = name.rest(first + 1);
    if event.value.starts_with("repeat(") {
        check_repeat(&event)
    } else {
        check_name(&event)
    }
}

/// > accessKey-value ::= "accessKey(" character ")" ( S? ("+"|"-") S? Clock-value )?
///
/// The steps of SMIL Animation that pick the kind of a value have no branch for it (they would read
/// it as an event name), so it is read by this grammar before them. Its character is one code
/// point, which can be a semicolon or a sign:
///
/// > The character is a single character from [ISO10646].
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax>
/// @see <https://www.w3.org/TR/smil-animation/#Timing-AccessKeyValueSyntax>
fn check_access_key(p: &Part<'_>) -> SmilResult {
    let args = p.rest("accessKey(".len());
    let Some(character) = args.value.chars().next() else {
        return Some(fail(&args, Reason::MissingToken, Some(vec![common(ACCESS_KEY)])));
    };
    let length = character.len_utf8();
    let bytes = args.value.as_bytes();
    // `accessKey())` has the character `)`; only `accessKey()` lacks one
    if bytes[0] == b')' && bytes.get(1) != Some(&b')') {
        return Some(fail(
            &args.slice(0, Some(0)),
            Reason::EmptyToken,
            Some(vec![common(ACCESS_KEY)]),
        ));
    }
    if bytes.get(length) != Some(&b')') {
        if length >= bytes.len() {
            return Some(fail(
                &args.rest(length),
                Reason::MissingToken,
                Some(vec![constant(")")]),
            ));
        }
        let close = args.value[length..].find(')').map(|close| close + length);
        return Some(fail(
            &args.slice(length, close),
            Reason::UnexpectedToken,
            Some(vec![common(ACCESS_KEY)]),
        ));
    }
    let rest = trim_s(&args.rest(length + 1));
    if rest.value.is_empty() {
        return None;
    }
    // Unlike an offset-value, the offset after an accessKey value has a sign
    if !rest.value.starts_with('+') && !rest.value.starts_with('-') {
        return Some(fail(
            &rest,
            Reason::UnexpectedToken,
            Some(vec![constant("+"), constant("-")]),
        ));
    }
    check_offset(&rest)
}

/// The fields of a wallclock value and the ranges they take.
///
/// > Months ::= 2DIGIT; range from 01 to 12
///
/// > Days ::= 2DIGIT; range from 01 to 31
///
/// > Hours24 ::= 2DIGIT; range from 00 to 23
///
/// The Minutes and Seconds of a wallclock value are those of clock values, 00 to 59.
///
/// @see <https://www.w3.org/TR/smil-animation/#Timing-WallclockSyncValueSyntax>
#[derive(Default)]
struct Wallclock {
    month: Option<(usize, usize)>,
    day: Option<(usize, usize)>,
    hours: Option<(usize, usize)>,
    minutes: Option<(usize, usize)>,
    seconds: Option<(usize, usize)>,
    tz_hours: Option<(usize, usize)>,
    tz_minutes: Option<(usize, usize)>,
}

/// > wallclock-val ::= "wallclock(" S (DateTime | WallTime) S ")"
///
/// > DateTime ::= Date "T" WallTime
///
/// > Date ::= Years "-" Months "-" Days
///
/// > WallTime ::= (HHMM-Time | HHMMSS-Time)(TZD)?
///
/// > HHMM-Time ::= Hours24 ":" Minutes
///
/// > HHMMSS-Time ::= Hours24 ":" Minutes ":" Seconds ("." Fraction)?
///
/// > TZD ::= "Z" | (("+" | "-") Hours24 ":" Minutes )
///
/// > Exactly the components shown here must be present, with exactly this punctuation.
///
/// Port of the JS pattern
/// `^(?:\d{4}-(\d{2})-(\d{2})(?:T(?=\d)|(?=[+Z-]|$)))?(?:(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(?:Z|[+-](\d{2}):(\d{2}))?$`.
///
/// @see <https://www.w3.org/TR/smil-animation/#Timing-WallclockSyncValueSyntax>
fn match_wallclock(value: &str) -> Option<Wallclock> {
    let b = value.as_bytes();
    let mut w = Wallclock::default();
    let mut i = 0;
    // The date, which a `T` before a digit, a time zone or the end follows
    let date_at = |i: usize| -> Option<usize> {
        if b.len() < i + 10
            || !b[i..i + 4].iter().all(u8::is_ascii_digit)
            || b[i + 4] != b'-'
            || !two_digits(value, i + 5)
            || b[i + 7] != b'-'
            || !two_digits(value, i + 8)
        {
            return None;
        }
        let after = i + 10;
        match b.get(after) {
            Some(b'T') if b.get(after + 1).is_some_and(u8::is_ascii_digit) => Some(after + 1),
            None | Some(b'+' | b'Z' | b'-') => Some(after),
            _ => None,
        }
    };
    if let Some(next) = date_at(i) {
        w.month = Some((i + 5, i + 7));
        w.day = Some((i + 8, i + 10));
        i = next;
    }
    if two_digits(value, i) && b.get(i + 2) == Some(&b':') && two_digits(value, i + 3) {
        w.hours = Some((i, i + 2));
        w.minutes = Some((i + 3, i + 5));
        i += 5;
        if b.get(i) == Some(&b':') && two_digits(value, i + 1) {
            w.seconds = Some((i + 1, i + 3));
            i += 3;
            if let Some((_, end)) = fraction_at(value, i) {
                i = end;
            }
        }
    }
    match b.get(i) {
        Some(b'Z') => i += 1,
        Some(b'+' | b'-') if two_digits(value, i + 1) && b.get(i + 3) == Some(&b':') && two_digits(value, i + 4) => {
            w.tz_hours = Some((i + 1, i + 3));
            w.tz_minutes = Some((i + 4, i + 6));
            i += 6;
        }
        _ => {}
    }
    (i == b.len()).then_some(w)
}

/// > wallclock-sync-value ::= "wallclock(" wallclock-value ")"
///
/// The value follows the grammar of SMIL Animation ([`match_wallclock`]), with one more form: a
/// date without a time, as SMIL Animation's own example has it, which its grammar leaves out and
/// later editions of SMIL allow:
///
/// > begin="wallclock(2000-01-01Z)"
///
/// @see <https://www.w3.org/TR/smil-animation/#BeginAttribute>
///
/// A day is checked against 01 to 31 only, whatever the month, as the grammar gives it.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax>
fn check_wallclock(p: &Part<'_>) -> SmilResult {
    let args = p.rest("wallclock(".len());
    let Some(close) = args.value.rfind(')') else {
        return Some(fail(
            &args.rest(args.value.len()),
            Reason::MissingToken,
            Some(vec![constant(")")]),
        ));
    };
    if close + 1 < args.value.len() {
        return Some(fail(&args.rest(close + 1), Reason::UnexpectedToken, None));
    }
    let time = trim_s(&args.slice(0, Some(close)));
    // The date and the time are each optional in the pattern, but one of them is there
    let Some(wallclock) = match_wallclock(time.value).filter(|w| w.month.is_some() || w.hours.is_some()) else {
        let reason = if time.value.is_empty() {
            Reason::EmptyToken
        } else {
            Reason::UnexpectedToken
        };
        return Some(fail(&time, reason, Some(vec![common(WALLCLOCK)])));
    };
    let fields = [
        (wallclock.month, 1, 12),
        (wallclock.day, 1, 31),
        (wallclock.hours, 0, 23),
        (wallclock.minutes, 0, MINUTES_OR_SECONDS_MAX),
        (wallclock.seconds, 0, MINUTES_OR_SECONDS_MAX),
        (wallclock.tz_hours, 0, 23),
        (wallclock.tz_minutes, 0, MINUTES_OR_SECONDS_MAX),
    ];
    for (field, min, max) in fields {
        let Some((start, end)) = field else {
            continue;
        };
        let n: u32 = time.value[start..end].parse().unwrap_or(0);
        if n < min || max < n {
            return Some(fail(
                &time.slice(start, Some(end)),
                Reason::OutOfRange,
                Some(vec![common(&format!("{min:02} to {max}"))]),
            ));
        }
    }
    None
}

/// One begin-value or end-value, by the steps of SMIL Animation: a value that begins with a digit
/// or a sign is an offset value; one that begins with `wallclock` is a wallclock-sync value; the
/// token `indefinite` is that keyword; anything else is cut before its first sign, and the part
/// before it is an ID or an event name. An ID that has an unescaped `-` is therefore cut there, and
/// what follows is read as an offset.
///
/// White space around the value and around a sign is ignored; white space inside a clock value, an
/// ID or an event name is reported, as the grammars say ("No embedded white space").
fn check_timing_value(item: &Part<'_>) -> SmilResult {
    let p = trim_s(item);
    if p.value.is_empty() {
        return Some(fail(&p, Reason::EmptyToken, Some(vec![common(TIMING_VALUE)])));
    }
    if matches!(p.value.as_bytes()[0], b'0'..=b'9' | b'+' | b'-') {
        return check_offset(&p);
    }
    if p.value.starts_with("wallclock(") {
        return check_wallclock(&p);
    }
    if p.value == "indefinite" {
        return None;
    }
    if p.value.starts_with("accessKey(") {
        return check_access_key(&p);
    }
    let sign = first_unescaped_sign(p.value);
    let token = trim_s(&match sign {
        None => p.clone(),
        Some(sign) => p.slice(0, Some(sign)),
    });
    let reference = check_reference(&token);
    let Some(sign) = sign else {
        return reference;
    };
    if reference.is_some() {
        return reference;
    }
    let mut offset = check_offset(&p.rest(sign))?;
    // What follows a sign that is not a clock value is most often the rest of an ID that has a "-"
    // (`fade-in.end`)
    if offset.reason == Reason::UnexpectedToken && offset.offset + offset.length == p.offset + p.value.len() {
        offset.expects = vec![common(OFFSET_AFTER_REFERENCE)];
        offset.expects_given = true;
    }
    Some(offset)
}

/// Splits a list at its semicolons. The character of an accessKey value can be a semicolon, which
/// does not split.
fn split_list<'a>(p: &Part<'a>) -> Vec<Part<'a>> {
    let mut items = Vec::new();
    let mut start = 0;
    let bytes = p.value.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        // An accessKey value starts an item: only white space is between it and the semicolon
        // before it
        if p.value[i..].starts_with("accessKey(") && p.value[start..i].trim().is_empty() {
            i += "accessKey(".len() + 1;
            continue;
        }
        if bytes[i] == b';' {
            items.push(p.slice(start, Some(i)));
            start = i + 1;
        }
        i += 1;
    }
    items.push(p.rest(start));
    items
}

/// TS `checkClockValue`: a Clock-value, the value of `min`, and of `dur`, `max` and `repeatDur`
/// beside their keywords. With `positive`, a value of 0 is out of range: `dur` and `max` say so.
///
/// > For Timecount values, the default metric suffix is "s" (for seconds). No embedded white space
/// > is allowed in clock values, although leading and trailing white space characters will be
/// > ignored.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax>
#[must_use]
pub fn check_clock_value(value: &str, positive: bool) -> CheckResult {
    let original: Rc<str> = Rc::from(value);
    let p = trim_s(&Part {
        value,
        offset: 0,
        original: &original,
    });
    if p.value.is_empty() {
        return CheckResult::Unmatched(fail(&p, Reason::EmptyToken, Some(vec![common(CLOCK_VALUE)])));
    }
    check_clock(&p, positive).map_or_else(matched, CheckResult::Unmatched)
}

/// TS `checkTimingValueList`: a begin-value-list or an end-value-list, which have the same grammar.
///
/// > begin-value-list ::= begin-value (S? ";" S? begin-value-list )?
///
/// > begin-value ::= ( offset-value | syncbase-value | event-value | repeat-value | accessKey-value
/// > | wallclock-sync-value | "indefinite" )
///
/// The grammar has no empty value, so an empty value of the list (a semicolon at its end) is
/// reported. An ID and an event name are checked only for their shape.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax>
/// @see <https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax>
#[must_use]
pub fn check_timing_value_list(value: &str) -> CheckResult {
    let original: Rc<str> = Rc::from(value);
    let whole = Part {
        value,
        offset: 0,
        original: &original,
    };
    for item in split_list(&whole) {
        if let Some(result) = check_timing_value(&item) {
            return CheckResult::Unmatched(result);
        }
    }
    matched()
}

/// TS `checkListOfValue`: the `values` attribute of the animation elements. Each value is parsed as
/// the target attribute is, which `attributeName` names, so only the list is checked: it has a
/// value.
///
/// > A semicolon-separated list of one or more values.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute>
/// @see <https://www.w3.org/TR/smil-animation/#ValuesAttribute>
#[must_use]
pub fn check_list_of_value(value: &str) -> CheckResult {
    let original: Rc<str> = Rc::from(value);
    let p = trim_s(&Part {
        value,
        offset: 0,
        original: &original,
    });
    if p.value.is_empty() {
        return CheckResult::Unmatched(fail(
            &p,
            Reason::EmptyToken,
            Some(vec![common("a semicolon-separated list of one or more values")]),
        ));
    }
    matched()
}

/// A clock value as an exact count of milliseconds: `count × 10^-scale` ms, where `scale` is the
/// number of digits of its fraction.
struct Milliseconds {
    count: u128,
    scale: u32,
}

fn to_milliseconds(value: &str) -> Option<Milliseconds> {
    let original: Rc<str> = Rc::from(value);
    let p = trim_s(&Part {
        value,
        offset: 0,
        original: &original,
    });
    if p.value.is_empty() || check_clock(&p, false).is_some() {
        return None;
    }
    let parse = |s: &str| -> Option<u128> { if s.is_empty() { Some(0) } else { s.parse().ok() } };
    if let Some(clock) = match_clock(p.value).filter(|c| c.len == p.value.len()) {
        let hours = clock.hours.map_or(Some(0), |(s, e)| parse(&p.value[s..e]))?;
        let minutes = parse(&p.value[clock.minutes.0..clock.minutes.1])?;
        let seconds = parse(&p.value[clock.seconds.0..clock.seconds.1])?;
        let fraction = clock.fraction.map_or("", |(s, e)| &p.value[s..e]);
        let scale = u32::try_from(fraction.len()).ok()?;
        let whole = hours * 3600 + minutes * 60 + seconds;
        return Some(Milliseconds {
            count: (whole.checked_mul(10u128.checked_pow(scale)?)? + parse(fraction)?).checked_mul(1000)?,
            scale,
        });
    }
    let number = number_prefix(p.value);
    let (integer, fraction) = match p.value[..number].split_once('.') {
        Some((integer, fraction)) => (integer, fraction),
        None => (&p.value[..number], ""),
    };
    let per_metric: u128 = match &p.value[number..] {
        "h" => 3_600_000,
        "min" => 60_000,
        "" | "s" => 1000,
        "ms" => 1,
        _ => return None,
    };
    let scale = u32::try_from(fraction.len()).ok()?;
    Some(Milliseconds {
        count: (parse(integer)?.checked_mul(10u128.checked_pow(scale)?)? + parse(fraction)?).checked_mul(per_metric)?,
        scale,
    })
}

/// TS `compareClockValues`: `Less` when `a` is the shorter time, `Equal` when they are the same
/// time, `Greater` when `a` is the longer, and `None` when either is not a Clock-value (`media`,
/// `indefinite`, a value that [`check_clock_value`] does not match). White space around a value is
/// ignored, as it is in the grammar. The comparison is exact: `1.1h` and `3960s` are the same time.
///
/// > If both min and max attributes are specified then the max value must be greater than or equal
/// > to the min value.
///
/// @see <https://www.w3.org/TR/smil-animation/#MinMax>
#[must_use]
pub fn compare_clock_values(a: &str, b: &str) -> Option<std::cmp::Ordering> {
    let x = to_milliseconds(a)?;
    let y = to_milliseconds(b)?;
    let scale = x.scale.max(y.scale);
    let left = x.count.checked_mul(10u128.checked_pow(scale - x.scale)?)?;
    let right = y.count.checked_mul(10u128.checked_pow(scale - y.scale)?)?;
    Some(left.cmp(&right))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cmp::Ordering;

    fn unmatched(result: CheckResult) -> (String, usize, Reason) {
        match result {
            CheckResult::Unmatched(info) => (info.raw, info.offset, info.reason),
            CheckResult::Matched => panic!("matched"),
        }
    }

    #[test]
    fn v6_smil_clock_values() {
        for value in [
            "0s",
            "02:30:03",
            "50:00:10.25",
            "02:33",
            "00:10.5",
            "3.2h",
            "45min",
            "30s",
            "5ms",
            "12.467",
            " 5s ",
        ] {
            assert!(check_clock_value(value, false).is_matched(), "{value}");
        }
        assert_eq!(unmatched(check_clock_value("foo", false)).2, Reason::UnexpectedToken);
        assert_eq!(unmatched(check_clock_value("0s", true)).2, Reason::OutOfRange);
        assert_eq!(
            unmatched(check_clock_value("5S", false)),
            ("S".to_owned(), 1, Reason::UnexpectedToken)
        );
        assert_eq!(unmatched(check_clock_value("1:60", false)).2, Reason::UnexpectedToken);
        assert_eq!(
            unmatched(check_clock_value("01:60", false)),
            ("60".to_owned(), 3, Reason::OutOfRange)
        );
    }

    #[test]
    fn v6_smil_timing_value_lists() {
        for value in [
            "0s",
            "a.begin+1s",
            "a.end - 2s",
            "click",
            "a.click",
            "a.repeat(2)",
            "repeat(1)+1s",
            "accessKey(;)",
            "accessKey(a) + 1s",
            "wallclock(2000-01-01Z)",
            "wallclock( 1997-07-16T19:20:30.45+01:00 )",
            "indefinite",
            "0s; 1s",
            "fade\\-in.end",
        ] {
            assert!(check_timing_value_list(value).is_matched(), "{value}");
        }
        assert_eq!(unmatched(check_timing_value_list("0s;")).2, Reason::EmptyToken);
        assert_eq!(unmatched(check_timing_value_list("baz baz")).2, Reason::UnexpectedToken);
        assert_eq!(
            unmatched(check_timing_value_list("wallclock(24:00)")),
            ("24".to_owned(), 10, Reason::OutOfRange)
        );
    }

    #[test]
    fn v6_smil_compare_clock_values() {
        assert_eq!(compare_clock_values("1.1h", "3960s"), Some(Ordering::Equal));
        assert_eq!(compare_clock_values("5s", "1s"), Some(Ordering::Greater));
        assert_eq!(compare_clock_values("00:01", "2"), Some(Ordering::Less));
        assert_eq!(compare_clock_values("media", "1s"), None);
    }
}
