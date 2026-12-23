//! chrono-node `locales/fr/`: French.

use super::super::calculation::assign_similar_date;
use super::super::calculation::duration::{Duration, Unit};
use super::super::calculation::weekdays::Modifier;
use super::super::calculation::years::find_most_likely_ad_year;
use super::super::common::casual_references as references;
use super::super::common::month_name::MonthNameReader;
use super::super::common::refiners::{merge_date_range, merge_date_time};
use super::super::common::specific_time::{after_noon, before_noon};
use super::super::common::time_expression::{TimeExpression, extract_primary_unless_year};
use super::super::common::{include_common_configuration, slash_date_format, specific_time, time_units};
use super::super::pattern::{
    DEFAULT_CONNECTOR_PATTERN, Dictionary, js, look_up, match_any_pattern, parse_float, parse_int,
    repeated_timeunit_pattern,
};
use super::super::results::{AM, Component, PM};
use super::super::{Chrono, Parser};

const INTEGER_WORD_DICTIONARY: Dictionary<f64> = &[
    ("un", 1.0),
    ("deux", 2.0),
    ("trois", 3.0),
    ("quatre", 4.0),
    ("cinq", 5.0),
    ("six", 6.0),
    ("sept", 7.0),
    ("huit", 8.0),
    ("neuf", 9.0),
    ("dix", 10.0),
    ("onze", 11.0),
    ("douze", 12.0),
    ("treize", 13.0),
];

const MONTH_DICTIONARY: Dictionary<f64> = &[
    ("janvier", 1.0),
    ("jan", 1.0),
    ("jan.", 1.0),
    ("janv", 1.0),
    ("janv.", 1.0),
    ("février", 2.0),
    ("fév", 2.0),
    ("fév.", 2.0),
    ("févr", 2.0),
    ("févr.", 2.0),
    ("fevrier", 2.0),
    ("fev", 2.0),
    ("fev.", 2.0),
    ("fevr", 2.0),
    ("fevr.", 2.0),
    ("mars", 3.0),
    ("mar", 3.0),
    ("mar.", 3.0),
    ("avril", 4.0),
    ("avr", 4.0),
    ("avr.", 4.0),
    ("mai", 5.0),
    ("juin", 6.0),
    ("juin.", 6.0),
    ("jun", 6.0),
    ("jun.", 6.0),
    ("juillet", 7.0),
    ("juil", 7.0),
    ("juil.", 7.0),
    ("jul", 7.0),
    ("jul.", 7.0),
    ("août", 8.0),
    ("août.", 8.0),
    ("aout", 8.0),
    ("aout.", 8.0),
    ("septembre", 9.0),
    ("sep", 9.0),
    ("sep.", 9.0),
    ("sept", 9.0),
    ("sept.", 9.0),
    ("octobre", 10.0),
    ("oct", 10.0),
    ("oct.", 10.0),
    ("novembre", 11.0),
    ("nov", 11.0),
    ("nov.", 11.0),
    ("décembre", 12.0),
    ("decembre", 12.0),
    ("dec", 12.0),
    ("dec.", 12.0),
    ("déc", 12.0),
    ("déc.", 12.0),
];

const TIME_UNIT_DICTIONARY: Dictionary<Unit> = &[
    ("sec", Unit::Second),
    ("seconde", Unit::Second),
    ("secondes", Unit::Second),
    ("min", Unit::Minute),
    ("mins", Unit::Minute),
    ("minute", Unit::Minute),
    ("minutes", Unit::Minute),
    ("h", Unit::Hour),
    ("hr", Unit::Hour),
    ("hrs", Unit::Hour),
    ("heure", Unit::Hour),
    ("heures", Unit::Hour),
    ("jour", Unit::Day),
    ("jours", Unit::Day),
    ("semaine", Unit::Week),
    ("semaines", Unit::Week),
    ("mois", Unit::Month),
    ("trimestre", Unit::Quarter),
    ("trimestres", Unit::Quarter),
    ("ans", Unit::Year),
    ("année", Unit::Year),
    ("années", Unit::Year),
];

const WEEKDAY_DICTIONARY: Dictionary<f64> = &[
    ("dimanche", 0.0),
    ("dim", 0.0),
    ("lundi", 1.0),
    ("lun", 1.0),
    ("mardi", 2.0),
    ("mar", 2.0),
    ("mercredi", 3.0),
    ("mer", 3.0),
    ("jeudi", 4.0),
    ("jeu", 4.0),
    ("vendredi", 5.0),
    ("ven", 5.0),
    ("samedi", 6.0),
    ("sam", 6.0),
];

/// `NUMBER_PATTERN`
fn number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]+|[0-9]+\.[0-9]+|une?\b|quelques?|demi-?)",
        match_any_pattern(INTEGER_WORD_DICTIONARY)
    )
}

fn parse_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    if let Some(value) = look_up(INTEGER_WORD_DICTIONARY, &number) {
        value
    } else if number == "une" {
        1.0
    } else if number.contains("quelque") {
        3.0
    } else if number.contains("demi") {
        0.5
    } else {
        parse_float(&number)
    }
}

const ORDINAL_NUMBER_PATTERN: &str = "(?:[0-9]{1,2}(?:er)?)";

const YEAR_PATTERN: &str = r"(?:[1-9][0-9]{0,3}\s*(?:AC|AD|p\.\s*C(?:hr?)?\.\s*n\.)|[1-2][0-9]{3}|[5-9][0-9])";

fn parse_year(text: &str) -> f64 {
    let number = parse_int(text);
    if js!("AC", "i").is_match(text) {
        -number
    } else if js!("AD|C", "i").is_match(text) {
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
    repeated_timeunit_pattern("", &single_time_unit_pattern(), DEFAULT_CONNECTOR_PATTERN)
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
            month_name_little_endian(),
            time_expression(),
            specific_time_expression(),
            time_unit_ago_format(),
            time_unit_within_format(),
            weekday(),
        ],
        vec![
            merge_date_time(|between| js!(r"^\s*(T|à|a|au|vers|de|,|-)?\s*$").is_match(between)),
            merge_date_range(|between| js!(r"^\s*(à|a|au|-)\s*$", "i").is_match(between)),
        ],
    );
    chrono
        .parsers
        .splice(0..0, [time_unit_relative_format(), casual_time(), casual_date()]);
    chrono
}

/// `FRCasualDateParser`
fn casual_date() -> Parser {
    const PATTERN: &str = r"(maintenant|aujourd'hui|demain|hier|cette\s*nuit|la\s*veille)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let reference = &context.reference;
        let components = match found.text().to_lowercase().as_str() {
            "maintenant" => references::now(reference),
            "aujourd'hui" => references::today(reference),
            "hier" => references::yesterday(reference),
            "demain" => references::tomorrow(reference),
            text => {
                let mut components = context.components();
                let mut date = reference.date();
                if text.starts_with("cette") {
                    components.imply(Component::Hour, 22.0);
                    components.imply(Component::Meridiem, PM);
                } else {
                    // la veille
                    date.add_days(-1.0);
                    components.imply(Component::Hour, 0.0);
                }
                assign_similar_date(&mut components, &date);
                components
            }
        };
        Some(context.result_of(found, components))
    })
}

/// `FRCasualTimeParser`
fn casual_time() -> Parser {
    const PATTERN: &str = r"(cet?)?\s*(matin|soir|après-midi|aprem|a midi|à minuit)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let (hour, meridiem) = match found.group(2).to_lowercase().as_str() {
            "après-midi" | "aprem" => (14.0, PM),
            "soir" => (18.0, PM),
            "matin" => (8.0, AM),
            "a midi" => (12.0, AM),
            // à minuit
            _ => (0.0, AM),
        };
        let mut components = context.components();
        components.imply(Component::Hour, hour);
        components.imply(Component::Minute, 0.0);
        components.imply(Component::Meridiem, meridiem);
        Some(context.result_of(found, components.into_casual_reference()))
    })
}

/// `FRMonthNameLittleEndianParser`
fn month_name_little_endian() -> Parser {
    const READER: MonthNameReader = MonthNameReader {
        months: MONTH_DICTIONARY,
        parse_day: parse_int,
        parse_year,
    };
    let month = match_any_pattern(MONTH_DICTIONARY);
    let pattern = format!(
        r"(?:on\s*?)?({ORDINAL_NUMBER_PATTERN})(?:\s*(?:au|\-|\–|jusqu'au?|\s)\s*({ORDINAL_NUMBER_PATTERN}))?(?:-|/|\s*(?:de)?\s*)({month})(?:(?:-|/|,?\s*)({YEAR_PATTERN}(?![^\s]\d)))?(?=\W|$)"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        READER.read_little_endian(context, found)
    })
}

/// `FRSpecificTimeExpressionParser`
fn specific_time_expression() -> Parser {
    const TIME: &str =
        r"(\d{1,2})(?:h|:)?(?:(\d{1,2})(?:m|:)?)?(?:(\d{1,2})(?:s|:)?)?(?:\s*(A\.M\.|P\.M\.|AM?|PM?))?(?=\W|$)";
    specific_time::parser(
        &format!(r"(^|\s|T)(?:(?:[àa])\s*)?{TIME}"),
        &format!(r"^\s*(\-|\–|\~|\〜|[àa]|\?)\s*{TIME}"),
        |am_pm, hour| {
            if am_pm.starts_with('a') {
                before_noon(hour)
            } else {
                after_noon(hour)
            }
        },
    )
}

/// `FRTimeExpressionParser`
fn time_expression() -> Parser {
    TimeExpression {
        primary_prefix: r"(?:(?:[àa])\s*)?",
        following_phase: r"\s*(?:\-|\–|\~|\〜|[àa]|\?)\s*",
        extract_primary: extract_primary_unless_year,
        ..TimeExpression::BASE
    }
    .parser()
}

/// `FRTimeUnitAgoFormatParser`
fn time_unit_ago_format() -> Parser {
    let pattern = format!(r"il y a\s*({})(?=(?:\W|$))", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1)).reverse()))
    })
}

/// `FRTimeUnitRelativeFormatParser.js`
fn time_unit_relative_format() -> Parser {
    const MODIFIER: &str = r"(?:\s*(prochaine?s?|derni[eè]re?s?|pass[ée]e?s?|pr[ée]c[ée]dents?|suivante?s?))?";
    let pattern = format!(
        r"(?:les?|la|l'|du|des?)\s*({})?{MODIFIER}\s*({}){MODIFIER}(?=\W|$)",
        number_pattern(),
        match_any_pattern(TIME_UNIT_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let number = found.truthy(1).map_or(1.0, parse_number_pattern);
        let unit = look_up(TIME_UNIT_DICTIONARY, &found.group(3).to_lowercase())?;
        let modifier = found.truthy(2).or_else(|| found.truthy(4))?.to_lowercase();
        let is_past = js!(r"derni[eè]re?s?|pass[ée]e?s?|pr[ée]c[ée]dents?").is_match(&modifier);
        Some(context.relative_result(found, Duration::of(unit, if is_past { -number } else { number })))
    })
}

/// `FRTimeUnitWithinFormatParser`
fn time_unit_within_format() -> Parser {
    let pattern = format!(r"(?:dans|en|pour|pendant|de)\s*({})(?=\W|$)", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1))))
    })
}

/// `FRWeekdayParser`
fn weekday() -> Parser {
    let pattern = format!(
        r"(?:(?:\,|\(|\（)\s*)?(?:(?:ce)\s*)?({})(?:\s*(?:\,|\)|\）))?(?:\s*(dernier|prochain)\s*)?(?=\W|\d|$)",
        match_any_pattern(WEEKDAY_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let weekday = look_up(WEEKDAY_DICTIONARY, &found.group(1).to_lowercase())?;
        let modifier = match found.group(2).to_lowercase().as_str() {
            "dernier" => Some(Modifier::Last),
            "prochain" => Some(Modifier::Next),
            _ => None,
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}
