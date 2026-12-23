//! chrono-node `locales/de/`: German.

use super::super::calculation::duration::{Duration, Unit};
use super::super::calculation::weekdays::Modifier;
use super::super::calculation::years::find_most_likely_ad_year;
use super::super::calculation::{assign_similar_date, imply_similar_time};
use super::super::common::casual_references as references;
use super::super::common::month_name::MonthNameReader;
use super::super::common::refiners::{merge_date_range, merge_date_time};
use super::super::common::specific_time::{after_noon, before_noon};
use super::super::common::time_expression::{TimeExpression, extract_primary_unless_year};
use super::super::common::{include_common_configuration, iso_format, slash_date_format, specific_time, time_units};
use super::super::pattern::{
    DEFAULT_CONNECTOR_PATTERN, Dictionary, js, look_up, match_any_pattern, parse_float, parse_int,
    repeated_timeunit_pattern,
};
use super::super::results::{AM, Component, PM, ParsingComponents};
use super::super::{Chrono, Parser};

const INTEGER_WORD_DICTIONARY: Dictionary<f64> = &[
    ("eins", 1.0),
    ("eine", 1.0),
    ("einem", 1.0),
    ("einen", 1.0),
    ("einer", 1.0),
    ("zwei", 2.0),
    ("drei", 3.0),
    ("vier", 4.0),
    ("fünf", 5.0),
    ("fuenf", 5.0),
    ("sechs", 6.0),
    ("sieben", 7.0),
    ("acht", 8.0),
    ("neun", 9.0),
    ("zehn", 10.0),
    ("elf", 11.0),
    ("zwölf", 12.0),
    ("zwoelf", 12.0),
];

const MONTH_DICTIONARY: Dictionary<f64> = &[
    ("januar", 1.0),
    ("jänner", 1.0),
    ("janner", 1.0),
    ("jan", 1.0),
    ("jan.", 1.0),
    ("februar", 2.0),
    ("feber", 2.0),
    ("feb", 2.0),
    ("feb.", 2.0),
    ("märz", 3.0),
    ("maerz", 3.0),
    ("mär", 3.0),
    ("mär.", 3.0),
    ("mrz", 3.0),
    ("mrz.", 3.0),
    ("april", 4.0),
    ("apr", 4.0),
    ("apr.", 4.0),
    ("mai", 5.0),
    ("juni", 6.0),
    ("jun", 6.0),
    ("jun.", 6.0),
    ("juli", 7.0),
    ("jul", 7.0),
    ("jul.", 7.0),
    ("august", 8.0),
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
    ("dezember", 12.0),
    ("dez", 12.0),
    ("dez.", 12.0),
];

const TIME_UNIT_DICTIONARY: Dictionary<Unit> = &[
    ("sek", Unit::Second),
    ("sekunde", Unit::Second),
    ("sekunden", Unit::Second),
    ("min", Unit::Minute),
    ("minute", Unit::Minute),
    ("minuten", Unit::Minute),
    ("h", Unit::Hour),
    ("std", Unit::Hour),
    ("stunde", Unit::Hour),
    ("stunden", Unit::Hour),
    ("tag", Unit::Day),
    ("tage", Unit::Day),
    ("tagen", Unit::Day),
    ("woche", Unit::Week),
    ("wochen", Unit::Week),
    ("monat", Unit::Month),
    ("monate", Unit::Month),
    ("monaten", Unit::Month),
    ("monats", Unit::Month),
    ("quartal", Unit::Quarter),
    ("quartals", Unit::Quarter),
    ("quartale", Unit::Quarter),
    ("quartalen", Unit::Quarter),
    ("a", Unit::Year),
    ("j", Unit::Year),
    ("jr", Unit::Year),
    ("jahr", Unit::Year),
    ("jahre", Unit::Year),
    ("jahren", Unit::Year),
    ("jahres", Unit::Year),
];

const WEEKDAY_DICTIONARY: Dictionary<f64> = &[
    ("sonntag", 0.0),
    ("so", 0.0),
    ("montag", 1.0),
    ("mo", 1.0),
    ("dienstag", 2.0),
    ("di", 2.0),
    ("mittwoch", 3.0),
    ("mi", 3.0),
    ("donnerstag", 4.0),
    ("do", 4.0),
    ("freitag", 5.0),
    ("fr", 5.0),
    ("samstag", 6.0),
    ("sa", 6.0),
];

/// `NUMBER_PATTERN`
fn number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]+|[0-9]+\.[0-9]+|halb?|halbe?|einigen?|wenigen?|mehreren?)",
        match_any_pattern(INTEGER_WORD_DICTIONARY)
    )
}

fn parse_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    if let Some(value) = look_up(INTEGER_WORD_DICTIONARY, &number) {
        value
    } else if number.contains("wenigen") {
        2.0
    } else if number.contains("halb") {
        0.5
    } else if number.contains("einigen") {
        3.0
    } else if number.contains("mehreren") {
        7.0
    } else {
        parse_float(&number)
    }
}

const YEAR_PATTERN: &str = r"(?:[0-9]{1,4}(?:\s*[vn]\.?\s*(?:C(?:hr)?|(?:u\.?|d\.?(?:\s*g\.?)?)?\s*Z)\.?|\s*(?:u\.?|d\.?(?:\s*g\.)?)\s*Z\.?)?)";

fn parse_year(text: &str) -> f64 {
    let number = parse_int(text);
    if text.contains(['v', 'V']) {
        -number
    } else if text.contains(['n', 'N', 'z', 'Z']) {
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
            iso_format::parser(),
            slash_date_format::parser(true),
            time_expression(),
            specific_time_expression(),
            month_name_little_endian(),
            weekday(),
            time_unit_within_format(),
        ],
        vec![
            merge_date_range(|between| js!(r"^\s*(bis(?:\s*(?:am|zum))?|-)\s*$", "i").is_match(between)),
            merge_date_time(|between| js!(r"^\s*(T|um|am|,|-)?\s*$").is_match(between)),
        ],
    );
    chrono
        .parsers
        .splice(0..0, [time_unit_relative_format(), casual_date(), casual_time()]);
    chrono
}

/// `DECasualDateParser`
fn casual_date() -> Parser {
    const DATE_GROUP: usize = 1;
    const TIME_GROUP: usize = 2;
    const PATTERN: &str = r"(jetzt|heute|morgen|übermorgen|uebermorgen|gestern|vorgestern|letzte\s*nacht)(?:\s*(morgen|vormittag|mittags?|nachmittag|abend|nacht|mitternacht))?(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let reference = &context.reference;
        let the_day_after = |days| {
            let mut components = context.components();
            let mut target = reference.date();
            target.add_days(days);
            assign_similar_date(&mut components, &target);
            imply_similar_time(&mut components, &target);
            components
        };
        let mut components = match found.group(DATE_GROUP).to_lowercase().as_str() {
            "jetzt" => references::now(reference),
            "heute" => references::today(reference),
            "morgen" => the_day_after(1.0),
            "übermorgen" | "uebermorgen" => the_day_after(2.0),
            "gestern" => the_day_after(-1.0),
            "vorgestern" => the_day_after(-2.0),
            // letzte Nacht
            _ => {
                let mut components = context.components();
                let mut target = reference.date();
                if target.hours() > 6.0 {
                    target.add_days(-1.0);
                }
                assign_similar_date(&mut components, &target);
                components.imply(Component::Hour, 0.0);
                components
            }
        };
        if let Some(time) = found.truthy(TIME_GROUP) {
            components = extract_time_components(components, &time.to_lowercase());
        }
        Some(context.result_of(found, components))
    })
}

/// `DECasualTimeParser`
fn casual_time() -> Parser {
    const PATTERN: &str = r"(diesen)?\s*(morgen|vormittag|mittags?|nachmittag|abend|nacht|mitternacht)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let mut components = context.components();
        imply_similar_time(&mut components, &context.reference.date());
        let components = extract_time_components(components, &found.group(2).to_lowercase());
        Some(context.result_of(found, components))
    })
}

/// `DECasualTimeParser.extractTimeComponents()`
fn extract_time_components(mut components: ParsingComponents, keyword: &str) -> ParsingComponents {
    let (hour, meridiem) = match keyword {
        "morgen" => (6.0, AM),
        "vormittag" => (9.0, AM),
        "mittag" | "mittags" => (12.0, AM),
        "nachmittag" => (15.0, PM),
        "abend" => (18.0, PM),
        "nacht" => (22.0, PM),
        // mitternacht
        _ => {
            if components.number(Component::Hour) > 1.0 {
                components.add_days_as_implied(1.0);
            }
            (0.0, AM)
        }
    };
    components.imply(Component::Hour, hour);
    components.imply(Component::Minute, 0.0);
    components.imply(Component::Second, 0.0);
    components.imply(Component::Meridiem, meridiem);
    components.into_casual_reference()
}

/// `DEMonthNameLittleEndianParser`
fn month_name_little_endian() -> Parser {
    const READER: MonthNameReader = MonthNameReader {
        months: MONTH_DICTIONARY,
        parse_day: parse_int,
        parse_year,
    };
    let month = match_any_pattern(MONTH_DICTIONARY);
    let pattern = format!(
        r"(?:am\s*?)?(?:den\s*?)?([0-9]{{1,2}})\.(?:\s*(?:bis(?:\s*(?:am|zum))?|\-|\–|\s)\s*([0-9]{{1,2}})\.?)?\s*({month})(?:(?:-|/|,?\s*)({YEAR_PATTERN}(?![^\s]\d)))?(?=\W|$)"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        READER.read_little_endian(context, found)
    })
}

/// `DESpecificTimeExpressionParser`
fn specific_time_expression() -> Parser {
    const TIME: &str = r"(\d{1,2})(?:h|:)?(?:(\d{1,2})(?:m|:)?)?(?:(\d{1,2})(?:s)?)?(?:\s*Uhr)?(?:\s*(morgens|vormittags|nachmittags|abends|nachts|am\s+(?:Morgen|Vormittag|Nachmittag|Abend)|in\s+der\s+Nacht))?(?=\W|$)";
    specific_time::parser(
        &format!(r"(^|\s|T)(?:(?:um|von)\s*)?{TIME}"),
        &format!(r"^\s*(\-|\–|\~|\〜|bis(?:\s+um)?|\?)\s*{TIME}"),
        |part_of_day, hour| {
            let is_night = part_of_day.contains("nacht");
            if part_of_day.contains("nachmittag") || part_of_day.contains("abend") {
                after_noon(hour)
            } else if is_night && hour < 6.0 {
                (hour, AM)
            } else if is_night && hour != 12.0 {
                (hour + 12.0, PM)
            } else {
                before_noon(hour)
            }
        },
    )
}

/// `DETimeExpressionParser`
fn time_expression() -> Parser {
    TimeExpression {
        primary_prefix: r"(?:(?:um|von)\s*)?",
        following_phase: r"\s*(?:\-|\–|\~|\〜|bis)\s*",
        extract_primary: extract_primary_unless_year,
        ..TimeExpression::BASE
    }
    .parser()
}

/// `DETimeUnitRelativeFormatParser.js`
fn time_unit_relative_format() -> Parser {
    const MODIFIER: &str = "nächste|kommende|folgende|letzte|vergangene|vorige|vor(?:her|an)gegangene";
    let pattern = format!(
        r"(?:\s*((?:{MODIFIER})(?:s|n|m|r)?|vor|in)\s*)?({})?(?:\s*({MODIFIER})(?:s|n|m|r)?)?\s*({})(?=\W|$)",
        number_pattern(),
        match_any_pattern(TIME_UNIT_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let number = found.truthy(2).map_or(1.0, parse_number_pattern);
        let unit = look_up(TIME_UNIT_DICTIONARY, &found.group(4).to_lowercase())?;
        let modifier = found.truthy(1).or_else(|| found.truthy(3))?.to_lowercase();
        let is_past = ["vor", "letzte", "vergangen"]
            .iter()
            .any(|word| modifier.contains(word));
        Some(context.relative_result(found, Duration::of(unit, if is_past { -number } else { number })))
    })
}

/// `DETimeUnitWithinFormatParser`
fn time_unit_within_format() -> Parser {
    let pattern = format!(r"(?:in|für|während)\s*({})(?=\W|$)", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1))))
    })
}

/// `DEWeekdayParser`
fn weekday() -> Parser {
    const PREFIX_GROUP: usize = 1;
    const WEEKDAY_GROUP: usize = 2;
    const SUFFIX_GROUP: usize = 3;
    let pattern = format!(
        r"(?:(?:\,|\(|\（)\s*)?(?:a[mn]\s*?)?(?:(diese[mn]|letzte[mn]|n(?:ä|ae)chste[mn])\s*)?({})(?:\s*(?:\,|\)|\）))?(?:\s*(diese|letzte|n(?:ä|ae)chste)\s*woche)?(?=\W|$)",
        match_any_pattern(WEEKDAY_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let weekday = look_up(WEEKDAY_DICTIONARY, &found.group(WEEKDAY_GROUP).to_lowercase())?;
        let modifier = found.truthy(PREFIX_GROUP).or_else(|| found.truthy(SUFFIX_GROUP));
        let modifier = modifier.unwrap_or_default().to_lowercase();
        let modifier = if modifier.contains("letzte") {
            Some(Modifier::Last)
        } else if modifier.contains("chste") {
            Some(Modifier::Next)
        } else if modifier.contains("diese") {
            Some(Modifier::This)
        } else {
            None
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}
