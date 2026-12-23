//! chrono-node `locales/nl/`: Dutch.

use super::super::calculation::duration::{Duration, Unit};
use super::super::calculation::weekdays::Modifier;
use super::super::calculation::years::find_most_likely_ad_year;
use super::super::calculation::{assign_similar_date, imply_similar_time};
use super::super::common::casual_references as references;
use super::super::common::month_name::{self, MonthNameReader, month_components, month_of};
use super::super::common::refiners::{merge_date_range, merge_date_time};
use super::super::common::time_expression::{TimeExpression, extract_primary_unless_year};
use super::super::common::time_units::{self, present_period};
use super::super::common::{include_common_configuration, slash_date_format};
use super::super::pattern::{
    DEFAULT_CONNECTOR_PATTERN, Dictionary, js, look_up, match_any_pattern, parse_float, parse_int,
    repeated_timeunit_pattern,
};
use super::super::results::{AM, Component, PM};
use super::super::{Chrono, Parser};

const INTEGER_WORD_DICTIONARY: Dictionary<f64> = &[
    ("een", 1.0),
    ("twee", 2.0),
    ("drie", 3.0),
    ("vier", 4.0),
    ("vijf", 5.0),
    ("zes", 6.0),
    ("zeven", 7.0),
    ("acht", 8.0),
    ("negen", 9.0),
    ("tien", 10.0),
    ("elf", 11.0),
    ("twaalf", 12.0),
];

const MONTH_DICTIONARY: Dictionary<f64> = &[
    ("januari", 1.0),
    ("jan", 1.0),
    ("jan.", 1.0),
    ("februari", 2.0),
    ("feb", 2.0),
    ("feb.", 2.0),
    ("maart", 3.0),
    ("mar", 3.0),
    ("mar.", 3.0),
    ("mrt", 3.0),
    ("mrt.", 3.0),
    ("april", 4.0),
    ("apr", 4.0),
    ("apr.", 4.0),
    ("mei", 5.0),
    ("juni", 6.0),
    ("jun", 6.0),
    ("jun.", 6.0),
    ("juli", 7.0),
    ("jul", 7.0),
    ("jul.", 7.0),
    ("augustus", 8.0),
    ("aug", 8.0),
    ("aug.", 8.0),
    ("september", 9.0),
    ("sep", 9.0),
    ("sep.", 9.0),
    ("sept", 9.0),
    ("sept.", 9.0),
    ("oktober", 10.0),
    ("okt", 10.0),
    ("okt.", 10.0),
    ("november", 11.0),
    ("nov", 11.0),
    ("nov.", 11.0),
    ("december", 12.0),
    ("dec", 12.0),
    ("dec.", 12.0),
];

const ORDINAL_WORD_DICTIONARY: Dictionary<f64> = &[
    ("eerste", 1.0),
    ("tweede", 2.0),
    ("derde", 3.0),
    ("vierde", 4.0),
    ("vijfde", 5.0),
    ("zesde", 6.0),
    ("zevende", 7.0),
    ("achtste", 8.0),
    ("negende", 9.0),
    ("tiende", 10.0),
    ("elfde", 11.0),
    ("twaalfde", 12.0),
    ("dertiende", 13.0),
    ("veertiende", 14.0),
    ("vijftiende", 15.0),
    ("zestiende", 16.0),
    ("zeventiende", 17.0),
    ("achttiende", 18.0),
    ("negentiende", 19.0),
    ("twintigste", 20.0),
    ("eenentwintigste", 21.0),
    ("tweeëntwintigste", 22.0),
    ("drieentwintigste", 23.0),
    ("vierentwintigste", 24.0),
    ("vijfentwintigste", 25.0),
    ("zesentwintigste", 26.0),
    ("zevenentwintigste", 27.0),
    ("achtentwintig", 28.0),
    ("negenentwintig", 29.0),
    ("dertigste", 30.0),
    ("eenendertigste", 31.0),
];

const TIME_UNIT_DICTIONARY: Dictionary<Unit> = &[
    ("sec", Unit::Second),
    ("second", Unit::Second),
    ("seconden", Unit::Second),
    ("min", Unit::Minute),
    ("mins", Unit::Minute),
    ("minute", Unit::Minute),
    ("minuut", Unit::Minute),
    ("minuten", Unit::Minute),
    ("minuutje", Unit::Minute),
    ("h", Unit::Hour),
    ("hr", Unit::Hour),
    ("hrs", Unit::Hour),
    ("uur", Unit::Hour),
    ("u", Unit::Hour),
    ("uren", Unit::Hour),
    ("dag", Unit::Day),
    ("dagen", Unit::Day),
    ("week", Unit::Week),
    ("weken", Unit::Week),
    ("maand", Unit::Month),
    ("maanden", Unit::Month),
    ("jaar", Unit::Year),
    ("jr", Unit::Year),
    ("jaren", Unit::Year),
];

const WEEKDAY_DICTIONARY: Dictionary<f64> = &[
    ("zondag", 0.0),
    ("zon", 0.0),
    ("zon.", 0.0),
    ("zo", 0.0),
    ("zo.", 0.0),
    ("maandag", 1.0),
    ("ma", 1.0),
    ("ma.", 1.0),
    ("dinsdag", 2.0),
    ("din", 2.0),
    ("din.", 2.0),
    ("di", 2.0),
    ("di.", 2.0),
    ("woensdag", 3.0),
    ("woe", 3.0),
    ("woe.", 3.0),
    ("wo", 3.0),
    ("wo.", 3.0),
    ("donderdag", 4.0),
    ("dond", 4.0),
    ("dond.", 4.0),
    ("do", 4.0),
    ("do.", 4.0),
    ("vrijdag", 5.0),
    ("vrij", 5.0),
    ("vrij.", 5.0),
    ("vr", 5.0),
    ("vr.", 5.0),
    ("zaterdag", 6.0),
    ("zat", 6.0),
    ("zat.", 6.0),
    ("za", 6.0),
    ("za.", 6.0),
];

/// `NUMBER_PATTERN`
fn number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]+|[0-9]+[\.,][0-9]+|halve?|half|paar)",
        match_any_pattern(INTEGER_WORD_DICTIONARY)
    )
}

fn parse_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    if let Some(value) = look_up(INTEGER_WORD_DICTIONARY, &number) {
        value
    } else if number == "paar" {
        2.0
    } else if number == "half" || number.contains("halv") {
        0.5
    } else {
        parse_float(&number.replacen(',', ".", 1))
    }
}

/// `ORDINAL_NUMBER_PATTERN`
fn ordinal_number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]{{1,2}}(?:ste|de)?)",
        match_any_pattern(ORDINAL_WORD_DICTIONARY)
    )
}

fn parse_ordinal_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    look_up(ORDINAL_WORD_DICTIONARY, &number).unwrap_or_else(|| parse_int(&number))
}

const YEAR_PATTERN: &str = r"(?:[1-9][0-9]{0,3}\s*(?:voor Christus|na Christus)|[1-2][0-9]{3}|[5-9][0-9])";

fn parse_year(text: &str) -> f64 {
    let number = parse_int(text);
    if js!("voor Christus", "i").is_match(text) {
        -number
    } else if js!("na Christus", "i").is_match(text) {
        number
    } else {
        find_most_likely_ad_year(number)
    }
}

/// `SINGLE_TIME_UNIT_PATTERN`
fn single_time_unit_pattern() -> String {
    format!(
        r"({})\s{{0,5}}({})\s{{0,5}}",
        number_pattern(),
        match_any_pattern(TIME_UNIT_DICTIONARY)
    )
}

/// `TIME_UNITS_PATTERN`
fn time_units_pattern() -> String {
    repeated_timeunit_pattern(
        r"(?:(?:binnen|in)\s*)?",
        &single_time_unit_pattern(),
        DEFAULT_CONNECTOR_PATTERN,
    )
}

fn parse_duration(text: &str) -> Duration {
    time_units::parse_duration(text, js!(&single_time_unit_pattern(), "i"), false, |found| {
        let unit = look_up(TIME_UNIT_DICTIONARY, &found.group(2).to_lowercase())?;
        Some((unit, parse_number_pattern(found.group(1))))
    })
}

/// `createCasualConfiguration()`
pub fn casual() -> Chrono {
    let mut chrono = include_common_configuration(
        vec![
            slash_date_format::parser(true),
            time_unit_within_format(),
            month_name_middle_endian(),
            month_name(),
            weekday(),
            casual_year_month_day(),
            month_name::slash_month_format(|_, _| true),
            time_expression(),
            time_unit_ago_format(),
            time_unit_later_format(),
        ],
        vec![
            merge_date_time(|between| js!(r"^\s*(om|na|voor|in de|,|-)?\s*$").is_match(between)),
            merge_date_range(|between| js!(r"^\s*(tot|-)\s*$", "i").is_match(between)),
        ],
    );
    let first = [
        time_unit_casual_relative_format(),
        relative_date_format(),
        month_name(),
        casual_date_time(),
        casual_time(),
        casual_date(),
    ];
    chrono.parsers.splice(0..0, first);
    chrono
}

/// `NLCasualDateParser`
fn casual_date() -> Parser {
    const PATTERN: &str = r"(nu|vandaag|morgen|morgend|gisteren)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let reference = &context.reference;
        let components = match found.text().to_lowercase().as_str() {
            "nu" => references::now(reference),
            "vandaag" => references::today(reference),
            "gisteren" => references::yesterday(reference),
            // morgen, morgend
            _ => references::tomorrow(reference),
        };
        Some(context.result_of(found, components))
    })
}

/// `NLCasualDateTimeParser`
fn casual_date_time() -> Parser {
    const DATE_GROUP: usize = 1;
    const TIME_OF_DAY_GROUP: usize = 2;
    const PATTERN: &str = r"(gisteren|morgen|van)(ochtend|middag|namiddag|avond|nacht)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let mut components = context.components();
        let mut date = context.reference.date();
        match found.group(DATE_GROUP).to_lowercase().as_str() {
            "gisteren" => date.add_days(-1.0),
            "morgen" => {
                date.add_days(1.0);
                imply_similar_time(&mut components, &date);
            }
            // van
            _ => {}
        }
        assign_similar_date(&mut components, &date);
        let time = match found.group(TIME_OF_DAY_GROUP).to_lowercase().as_str() {
            "ochtend" => Some((6.0, AM)),
            "middag" => Some((12.0, AM)),
            "namiddag" => Some((15.0, PM)),
            "avond" => Some((20.0, PM)),
            // nacht
            _ => None,
        };
        if let Some((hour, meridiem)) = time {
            components.imply(Component::Hour, hour);
            components.imply(Component::Meridiem, meridiem);
        }
        Some(context.result_of(found, components))
    })
}

/// `NLCasualTimeParser`
fn casual_time() -> Parser {
    const DAY_GROUP: usize = 1;
    const MOMENT_GROUP: usize = 2;
    const PATTERN: &str =
        r"(deze)?\s*(namiddag|avond|middernacht|ochtend|middag|'s middags|'s avonds|'s ochtends)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let mut components = context.components();
        // Only the word in lower case, in chrono-node as well
        if found.get(DAY_GROUP) == Some("deze") {
            assign_similar_date(&mut components, &context.reference.date());
        }
        let (hour, meridiem) = match found.group(MOMENT_GROUP).to_lowercase().as_str() {
            "namiddag" => (15.0, PM),
            "avond" => (20.0, PM),
            "ochtend" | "'s ochtends" => (6.0, AM),
            "middag" | "'s middags" => (12.0, AM),
            "middernacht" => {
                let mut next_day = context.reference.date();
                next_day.add_days(1.0);
                assign_similar_date(&mut components, &next_day);
                imply_similar_time(&mut components, &next_day);
                components.imply(Component::Hour, 0.0);
                components.imply(Component::Minute, 0.0);
                components.imply(Component::Second, 0.0);
                return Some(context.result_of(found, components.into_casual_reference()));
            }
            // `'s avonds`, which a misspelt `case` of chrono-node misses
            _ => return Some(context.result_of(found, components)),
        };
        components.imply(Component::Hour, hour);
        components.imply(Component::Meridiem, meridiem);
        Some(context.result_of(found, components.into_casual_reference()))
    })
}

/// `NLCasualYearMonthDayParser`
fn casual_year_month_day() -> Parser {
    const YEAR_NUMBER_GROUP: usize = 1;
    const MONTH_NAME_GROUP: usize = 2;
    const MONTH_NUMBER_GROUP: usize = 3;
    const DATE_NUMBER_GROUP: usize = 4;
    let pattern = format!(
        r"([0-9]{{4}})[\.\/\s](?:({})|([0-9]{{1,2}}))[\.\/\s]([0-9]{{1,2}})(?=\W|$)",
        match_any_pattern(MONTH_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let month = found
            .truthy(MONTH_NUMBER_GROUP)
            .map_or_else(|| month_of(MONTH_DICTIONARY, found.group(MONTH_NAME_GROUP)), parse_int);
        if !(1.0..=12.0).contains(&month) {
            return None;
        }
        let components = context
            .components()
            .with(Component::Day, parse_int(found.group(DATE_NUMBER_GROUP)))
            .with(Component::Month, month)
            .with(Component::Year, parse_int(found.group(YEAR_NUMBER_GROUP)));
        Some(context.result_of(found, components))
    })
}

/// `NLMonthNameMiddleEndianParser`, which reads the day before the month
fn month_name_middle_endian() -> Parser {
    const READER: MonthNameReader = MonthNameReader {
        months: MONTH_DICTIONARY,
        parse_day: parse_ordinal_number_pattern,
        parse_year,
    };
    let ordinal = ordinal_number_pattern();
    let month = match_any_pattern(MONTH_DICTIONARY);
    let pattern = format!(
        r"(?:on\s*?)?({ordinal})(?:\s*(?:tot|\-|\–|until|through|till|\s)\s*({ordinal}))?(?:-|/|\s*(?:of)?\s*)({month})(?:(?:-|/|,?\s*)({YEAR_PATTERN}(?![^\s]\d)))?(?=\W|$)"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        READER.read_little_endian(context, found)
    })
}

/// `NLMonthNameParser`
fn month_name() -> Parser {
    let pattern = format!(
        r"({})\s*(?:[,-]?\s*({YEAR_PATTERN})?)?(?=[^\s\w]|\s+[^0-9]|\s+$|$)",
        match_any_pattern(MONTH_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let month = month_of(MONTH_DICTIONARY, found.group(1));
        let year = found.truthy(2).map(parse_year);
        Some(context.result_of(found, month_components(context, year, month)))
    })
}

/// `NLRelativeDateFormatParser`
fn relative_date_format() -> Parser {
    let pattern = format!(
        r"(dit|deze|(?:aan)?komend|volgend|afgelopen|vorig)e?\s*({})(?=\s*)(?=\W|$)",
        match_any_pattern(TIME_UNIT_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let unit_word = found.group(2).to_lowercase();
        let unit = look_up(TIME_UNIT_DICTIONARY, &unit_word)?;
        Some(match found.group(1).to_lowercase().as_str() {
            "volgend" | "komend" | "aankomend" => context.relative_result(found, Duration::of(unit, 1.0)),
            "afgelopen" | "vorig" => context.relative_result(found, Duration::of(unit, -1.0)),
            // dit, deze
            _ => {
                let is_singular = ["week", "maand", "jaar"].iter().any(|word| unit_word.contains(word));
                context.result_of(found, present_period(context, is_singular.then_some(unit)))
            }
        })
    })
}

/// `NLTimeExpressionParser`
fn time_expression() -> Parser {
    TimeExpression {
        primary_prefix: r"(?:(?:om)\s*)?",
        following_phase: r"\s*(?:\-|\–|\~|\〜|om|\?)\s*",
        primary_suffix: r"(?:\s*(?:uur))?(?!/)(?=\W|$)",
        extract_primary: extract_primary_unless_year,
        ..TimeExpression::BASE
    }
    .parser()
}

/// `NLTimeUnitAgoFormatParser`
fn time_unit_ago_format() -> Parser {
    let pattern = format!(r"({})(?:geleden|voor|eerder)(?=(?:\W|$))", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1)).reverse()))
    })
}

/// `NLTimeUnitCasualRelativeFormatParser`
fn time_unit_casual_relative_format() -> Parser {
    let pattern = format!(
        r"(dit|deze|vorig|afgelopen|(?:aan)?komend|over|\+|-)e?\s*({})(?=\W|$)",
        time_units_pattern()
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let duration = parse_duration(found.group(2));
        let duration = match found.group(1).to_lowercase().as_str() {
            "vorig" | "afgelopen" | "-" => duration.reverse(),
            _ => duration,
        };
        Some(context.relative_result(found, duration))
    })
}

/// `NLTimeUnitLaterFormatParser`
fn time_unit_later_format() -> Parser {
    let pattern = format!(
        r"({})(later|na|vanaf nu|voortaan|vooruit|uit)(?=(?:\W|$))",
        time_units_pattern()
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1))))
    })
}

/// `NLTimeUnitWithinFormatParser`
fn time_unit_within_format() -> Parser {
    let pattern = format!(r"(?:binnen|in|binnen de|voor)\s*({})(?=\W|$)", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1))))
    })
}

/// `NLWeekdayParser`
fn weekday() -> Parser {
    const PREFIX_GROUP: usize = 1;
    const WEEKDAY_GROUP: usize = 2;
    let pattern = format!(
        r"(?:(?:\,|\(|\（)\s*)?(?:op\s*?)?(?:(deze|vorige|volgende)\s*(?:week\s*)?)?({})(?=\W|$)",
        match_any_pattern(WEEKDAY_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let weekday = look_up(WEEKDAY_DICTIONARY, &found.group(WEEKDAY_GROUP).to_lowercase())?;
        let modifier = match found.group(PREFIX_GROUP).to_lowercase().as_str() {
            "vorige" => Some(Modifier::Last),
            "volgende" => Some(Modifier::Next),
            "deze" => Some(Modifier::This),
            _ => None,
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}
