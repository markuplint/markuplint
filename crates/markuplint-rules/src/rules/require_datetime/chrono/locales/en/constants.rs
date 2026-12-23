//! chrono-node `locales/en/constants.js`.

use super::super::super::calculation::duration::{Duration, Unit};
use super::super::super::calculation::years::find_most_likely_ad_year;
use super::super::super::common::time_units;
use super::super::super::pattern::{
    Dictionary, js, look_up, match_any_pattern, parse_float, parse_int, repeated_timeunit_pattern,
};

pub const FULL_MONTH_NAME_DICTIONARY: Dictionary<f64> = &[
    ("january", 1.0),
    ("february", 2.0),
    ("march", 3.0),
    ("april", 4.0),
    ("may", 5.0),
    ("june", 6.0),
    ("july", 7.0),
    ("august", 8.0),
    ("september", 9.0),
    ("october", 10.0),
    ("november", 11.0),
    ("december", 12.0),
];

const INTEGER_WORD_DICTIONARY: Dictionary<f64> = &[
    ("one", 1.0),
    ("two", 2.0),
    ("three", 3.0),
    ("four", 4.0),
    ("five", 5.0),
    ("six", 6.0),
    ("seven", 7.0),
    ("eight", 8.0),
    ("nine", 9.0),
    ("ten", 10.0),
    ("eleven", 11.0),
    ("twelve", 12.0),
];

pub const MONTH_DICTIONARY: Dictionary<f64> = &[
    ("january", 1.0),
    ("february", 2.0),
    ("march", 3.0),
    ("april", 4.0),
    ("may", 5.0),
    ("june", 6.0),
    ("july", 7.0),
    ("august", 8.0),
    ("september", 9.0),
    ("october", 10.0),
    ("november", 11.0),
    ("december", 12.0),
    ("jan", 1.0),
    ("jan.", 1.0),
    ("feb", 2.0),
    ("feb.", 2.0),
    ("mar", 3.0),
    ("mar.", 3.0),
    ("apr", 4.0),
    ("apr.", 4.0),
    ("jun", 6.0),
    ("jun.", 6.0),
    ("jul", 7.0),
    ("jul.", 7.0),
    ("aug", 8.0),
    ("aug.", 8.0),
    ("sep", 9.0),
    ("sep.", 9.0),
    ("sept", 9.0),
    ("sept.", 9.0),
    ("oct", 10.0),
    ("oct.", 10.0),
    ("nov", 11.0),
    ("nov.", 11.0),
    ("dec", 12.0),
    ("dec.", 12.0),
];

const ORDINAL_WORD_DICTIONARY: Dictionary<f64> = &[
    ("first", 1.0),
    ("second", 2.0),
    ("third", 3.0),
    ("fourth", 4.0),
    ("fifth", 5.0),
    ("sixth", 6.0),
    ("seventh", 7.0),
    ("eighth", 8.0),
    ("ninth", 9.0),
    ("tenth", 10.0),
    ("eleventh", 11.0),
    ("twelfth", 12.0),
    ("thirteenth", 13.0),
    ("fourteenth", 14.0),
    ("fifteenth", 15.0),
    ("sixteenth", 16.0),
    ("seventeenth", 17.0),
    ("eighteenth", 18.0),
    ("nineteenth", 19.0),
    ("twentieth", 20.0),
    ("twenty first", 21.0),
    ("twenty-first", 21.0),
    ("twenty second", 22.0),
    ("twenty-second", 22.0),
    ("twenty third", 23.0),
    ("twenty-third", 23.0),
    ("twenty fourth", 24.0),
    ("twenty-fourth", 24.0),
    ("twenty fifth", 25.0),
    ("twenty-fifth", 25.0),
    ("twenty sixth", 26.0),
    ("twenty-sixth", 26.0),
    ("twenty seventh", 27.0),
    ("twenty-seventh", 27.0),
    ("twenty eighth", 28.0),
    ("twenty-eighth", 28.0),
    ("twenty ninth", 29.0),
    ("twenty-ninth", 29.0),
    ("thirtieth", 30.0),
    ("thirty first", 31.0),
    ("thirty-first", 31.0),
];

pub const TIME_UNIT_DICTIONARY: Dictionary<Unit> = &[
    ("s", Unit::Second),
    ("sec", Unit::Second),
    ("second", Unit::Second),
    ("seconds", Unit::Second),
    ("m", Unit::Minute),
    ("min", Unit::Minute),
    ("mins", Unit::Minute),
    ("minute", Unit::Minute),
    ("minutes", Unit::Minute),
    ("h", Unit::Hour),
    ("hr", Unit::Hour),
    ("hrs", Unit::Hour),
    ("hour", Unit::Hour),
    ("hours", Unit::Hour),
    ("d", Unit::Day),
    ("day", Unit::Day),
    ("days", Unit::Day),
    ("w", Unit::Week),
    ("week", Unit::Week),
    ("weeks", Unit::Week),
    ("mo", Unit::Month),
    ("mon", Unit::Month),
    ("mos", Unit::Month),
    ("month", Unit::Month),
    ("months", Unit::Month),
    ("qtr", Unit::Quarter),
    ("quarter", Unit::Quarter),
    ("quarters", Unit::Quarter),
    ("y", Unit::Year),
    ("yr", Unit::Year),
    ("year", Unit::Year),
    ("years", Unit::Year),
];

pub const WEEKDAY_DICTIONARY: Dictionary<f64> = &[
    ("sunday", 0.0),
    ("sun", 0.0),
    ("sun.", 0.0),
    ("monday", 1.0),
    ("mon", 1.0),
    ("mon.", 1.0),
    ("tuesday", 2.0),
    ("tue", 2.0),
    ("tue.", 2.0),
    ("wednesday", 3.0),
    ("wed", 3.0),
    ("wed.", 3.0),
    ("thursday", 4.0),
    ("thurs", 4.0),
    ("thurs.", 4.0),
    ("thur", 4.0),
    ("thur.", 4.0),
    ("thu", 4.0),
    ("thu.", 4.0),
    ("friday", 5.0),
    ("fri", 5.0),
    ("fri.", 5.0),
    ("saturday", 6.0),
    ("sat", 6.0),
    ("sat.", 6.0),
];

/// `NUMBER_PATTERN`
fn number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]+|[0-9]+\.[0-9]+|half(?:\s{{0,2}}an?)?|an?\b(?:\s{{0,2}}few)?|few|several|the|a?\s{{0,2}}couple\s{{0,2}}(?:of)?)",
        match_any_pattern(INTEGER_WORD_DICTIONARY)
    )
}

fn parse_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    if let Some(value) = look_up(INTEGER_WORD_DICTIONARY, &number) {
        value
    } else if matches!(number.as_str(), "a" | "an" | "the") {
        1.0
    } else if number.contains("few") {
        3.0
    } else if number.contains("half") {
        0.5
    } else if number.contains("couple") {
        2.0
    } else if number.contains("several") {
        7.0
    } else {
        parse_float(&number)
    }
}

/// `ORDINAL_NUMBER_PATTERN`
pub fn ordinal_number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]{{1,2}}(?:st|nd|rd|th)?)",
        match_any_pattern(ORDINAL_WORD_DICTIONARY)
    )
}

pub fn parse_ordinal_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    look_up(ORDINAL_WORD_DICTIONARY, &number).unwrap_or_else(|| parse_int(&number))
}

pub const YEAR_PATTERN: &str = r"(?:[1-9][0-9]{0,3}\s{0,2}(?:BE|AD|BC|BCE|CE)|[1-9][0-9]{3}|[0-9]{2}(?!\w|:\d|\s+(?:am|pm|o\s*clock|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)))";

pub fn parse_year(text: &str) -> f64 {
    let number = parse_int(text);
    if js!("BE", "i").is_match(text) {
        // The Buddhist era
        number - 543.0
    } else if js!("BCE?", "i").is_match(text) {
        -number
    } else if js!("(AD|CE)", "i").is_match(text) {
        number
    } else {
        find_most_likely_ad_year(number)
    }
}

/// `SINGLE_TIME_UNIT_PATTERN`
fn single_time_unit_pattern() -> String {
    format!(
        r"({})\s{{0,3}}({})",
        number_pattern(),
        match_any_pattern(TIME_UNIT_DICTIONARY)
    )
}

/// `TIME_UNITS_PATTERN`
pub fn time_units_pattern() -> String {
    repeated_timeunit_pattern(
        r"(?:(?:about|around)\s{0,3})?",
        &single_time_unit_pattern(),
        r"\s{0,5},?(?:\s*and)?\s{0,5}",
    )
}

/// `parseDuration()`: `None` when the text names no amount of a unit.
pub fn parse_duration(text: &str) -> Option<Duration> {
    let pattern = js!(&single_time_unit_pattern(), "i");
    let duration = time_units::parse_duration(text, pattern, true, |found| {
        // Letters only (`as`) are no amount of a unit
        if found.text().chars().all(|c| c.is_ascii_alphabetic()) {
            return None;
        }
        let unit = look_up(TIME_UNIT_DICTIONARY, &found.group(2).to_lowercase())?;
        Some((unit, parse_number_pattern(found.group(1))))
    });
    (!duration.is_empty()).then_some(duration)
}
