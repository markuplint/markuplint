//! chrono-node `locales/ru/`: Russian. Its patterns read the text as Unicode (`iu`), with a word boundary that knows
//! the Cyrillic letters.

use super::super::calculation::duration::{Duration, Unit};
use super::super::calculation::weekdays::Modifier;
use super::super::calculation::years::find_most_likely_ad_year;
use super::super::common::casual_references as references;
use super::super::common::month_name::{MonthNameReader, month_components, month_of};
use super::super::common::refiners::{merge_date_range, merge_date_time};
use super::super::common::time_expression::{TimeExpression, extract_primary_time_components, read_part_of_day};
use super::super::common::time_units::{self, present_period};
use super::super::common::{include_common_configuration, slash_date_format};
use super::super::pattern::{
    DEFAULT_CONNECTOR_PATTERN, Dictionary, Match, js, length, look_up, match_any_pattern, parse_float, parse_int,
    repeated_timeunit_pattern,
};
use super::super::results::ParsingResult;
use super::super::{Chrono, Context, Parser};

/// `REGEX_PARTS.leftBoundary`
const LEFT_BOUNDARY: &str = r"([^\p{L}\p{N}_]|^)";
/// `REGEX_PARTS.rightBoundary`
const RIGHT_BOUNDARY: &str = r"(?=[^\p{L}\p{N}_]|$)";
/// `REGEX_PARTS.flags`
const FLAGS: &str = "iu";

const FULL_MONTH_NAME_DICTIONARY: Dictionary<f64> = &[
    ("январь", 1.0),
    ("января", 1.0),
    ("январе", 1.0),
    ("февраль", 2.0),
    ("февраля", 2.0),
    ("феврале", 2.0),
    ("март", 3.0),
    ("марта", 3.0),
    ("марте", 3.0),
    ("апрель", 4.0),
    ("апреля", 4.0),
    ("апреле", 4.0),
    ("май", 5.0),
    ("мая", 5.0),
    ("мае", 5.0),
    ("июнь", 6.0),
    ("июня", 6.0),
    ("июне", 6.0),
    ("июль", 7.0),
    ("июля", 7.0),
    ("июле", 7.0),
    ("август", 8.0),
    ("августа", 8.0),
    ("августе", 8.0),
    ("сентябрь", 9.0),
    ("сентября", 9.0),
    ("сентябре", 9.0),
    ("октябрь", 10.0),
    ("октября", 10.0),
    ("октябре", 10.0),
    ("ноябрь", 11.0),
    ("ноября", 11.0),
    ("ноябре", 11.0),
    ("декабрь", 12.0),
    ("декабря", 12.0),
    ("декабре", 12.0),
];

const INTEGER_WORD_DICTIONARY: Dictionary<f64> = &[
    ("один", 1.0),
    ("одна", 1.0),
    ("одной", 1.0),
    ("одну", 1.0),
    ("две", 2.0),
    ("два", 2.0),
    ("двух", 2.0),
    ("три", 3.0),
    ("трех", 3.0),
    ("трёх", 3.0),
    ("четыре", 4.0),
    ("четырех", 4.0),
    ("четырёх", 4.0),
    ("пять", 5.0),
    ("пяти", 5.0),
    ("шесть", 6.0),
    ("шести", 6.0),
    ("семь", 7.0),
    ("семи", 7.0),
    ("восемь", 8.0),
    ("восьми", 8.0),
    ("девять", 9.0),
    ("девяти", 9.0),
    ("десять", 10.0),
    ("десяти", 10.0),
    ("одиннадцать", 11.0),
    ("одиннадцати", 11.0),
    ("двенадцать", 12.0),
    ("двенадцати", 12.0),
];

const MONTH_DICTIONARY: Dictionary<f64> = &[
    ("январь", 1.0),
    ("января", 1.0),
    ("январе", 1.0),
    ("февраль", 2.0),
    ("февраля", 2.0),
    ("феврале", 2.0),
    ("март", 3.0),
    ("марта", 3.0),
    ("марте", 3.0),
    ("апрель", 4.0),
    ("апреля", 4.0),
    ("апреле", 4.0),
    ("май", 5.0),
    ("мая", 5.0),
    ("мае", 5.0),
    ("июнь", 6.0),
    ("июня", 6.0),
    ("июне", 6.0),
    ("июль", 7.0),
    ("июля", 7.0),
    ("июле", 7.0),
    ("август", 8.0),
    ("августа", 8.0),
    ("августе", 8.0),
    ("сентябрь", 9.0),
    ("сентября", 9.0),
    ("сентябре", 9.0),
    ("октябрь", 10.0),
    ("октября", 10.0),
    ("октябре", 10.0),
    ("ноябрь", 11.0),
    ("ноября", 11.0),
    ("ноябре", 11.0),
    ("декабрь", 12.0),
    ("декабря", 12.0),
    ("декабре", 12.0),
    ("янв", 1.0),
    ("янв.", 1.0),
    ("фев", 2.0),
    ("фев.", 2.0),
    ("мар", 3.0),
    ("мар.", 3.0),
    ("апр", 4.0),
    ("апр.", 4.0),
    ("авг", 8.0),
    ("авг.", 8.0),
    ("сен", 9.0),
    ("сен.", 9.0),
    ("окт", 10.0),
    ("окт.", 10.0),
    ("ноя", 11.0),
    ("ноя.", 11.0),
    ("дек", 12.0),
    ("дек.", 12.0),
];

const ORDINAL_WORD_DICTIONARY: Dictionary<f64> = &[
    ("первое", 1.0),
    ("первого", 1.0),
    ("второе", 2.0),
    ("второго", 2.0),
    ("третье", 3.0),
    ("третьего", 3.0),
    ("четвертое", 4.0),
    ("четвертого", 4.0),
    ("пятое", 5.0),
    ("пятого", 5.0),
    ("шестое", 6.0),
    ("шестого", 6.0),
    ("седьмое", 7.0),
    ("седьмого", 7.0),
    ("восьмое", 8.0),
    ("восьмого", 8.0),
    ("девятое", 9.0),
    ("девятого", 9.0),
    ("десятое", 10.0),
    ("десятого", 10.0),
    ("одиннадцатое", 11.0),
    ("одиннадцатого", 11.0),
    ("двенадцатое", 12.0),
    ("двенадцатого", 12.0),
    ("тринадцатое", 13.0),
    ("тринадцатого", 13.0),
    ("четырнадцатое", 14.0),
    ("четырнадцатого", 14.0),
    ("пятнадцатое", 15.0),
    ("пятнадцатого", 15.0),
    ("шестнадцатое", 16.0),
    ("шестнадцатого", 16.0),
    ("семнадцатое", 17.0),
    ("семнадцатого", 17.0),
    ("восемнадцатое", 18.0),
    ("восемнадцатого", 18.0),
    ("девятнадцатое", 19.0),
    ("девятнадцатого", 19.0),
    ("двадцатое", 20.0),
    ("двадцатого", 20.0),
    ("двадцать первое", 21.0),
    ("двадцать первого", 21.0),
    ("двадцать второе", 22.0),
    ("двадцать второго", 22.0),
    ("двадцать третье", 23.0),
    ("двадцать третьего", 23.0),
    ("двадцать четвертое", 24.0),
    ("двадцать четвертого", 24.0),
    ("двадцать пятое", 25.0),
    ("двадцать пятого", 25.0),
    ("двадцать шестое", 26.0),
    ("двадцать шестого", 26.0),
    ("двадцать седьмое", 27.0),
    ("двадцать седьмого", 27.0),
    ("двадцать восьмое", 28.0),
    ("двадцать восьмого", 28.0),
    ("двадцать девятое", 29.0),
    ("двадцать девятого", 29.0),
    ("тридцатое", 30.0),
    ("тридцатого", 30.0),
    ("тридцать первое", 31.0),
    ("тридцать первого", 31.0),
];

const TIME_UNIT_DICTIONARY: Dictionary<Unit> = &[
    ("сек", Unit::Second),
    ("секунда", Unit::Second),
    ("секунд", Unit::Second),
    ("секунды", Unit::Second),
    ("секунду", Unit::Second),
    ("секундочка", Unit::Second),
    ("секундочки", Unit::Second),
    ("секундочек", Unit::Second),
    ("секундочку", Unit::Second),
    ("мин", Unit::Minute),
    ("минута", Unit::Minute),
    ("минут", Unit::Minute),
    ("минуты", Unit::Minute),
    ("минуту", Unit::Minute),
    ("минуток", Unit::Minute),
    ("минутки", Unit::Minute),
    ("минутку", Unit::Minute),
    ("минуточек", Unit::Minute),
    ("минуточки", Unit::Minute),
    ("минуточку", Unit::Minute),
    ("час", Unit::Hour),
    ("часов", Unit::Hour),
    ("часа", Unit::Hour),
    ("часу", Unit::Hour),
    ("часиков", Unit::Hour),
    ("часика", Unit::Hour),
    ("часике", Unit::Hour),
    ("часик", Unit::Hour),
    ("день", Unit::Day),
    ("дня", Unit::Day),
    ("дней", Unit::Day),
    ("суток", Unit::Day),
    ("сутки", Unit::Day),
    ("неделя", Unit::Week),
    ("неделе", Unit::Week),
    ("недели", Unit::Week),
    ("неделю", Unit::Week),
    ("недель", Unit::Week),
    ("недельке", Unit::Week),
    ("недельки", Unit::Week),
    ("неделек", Unit::Week),
    ("месяц", Unit::Month),
    ("месяце", Unit::Month),
    ("месяцев", Unit::Month),
    ("месяца", Unit::Month),
    ("квартал", Unit::Quarter),
    ("квартале", Unit::Quarter),
    ("кварталов", Unit::Quarter),
    ("год", Unit::Year),
    ("года", Unit::Year),
    ("году", Unit::Year),
    ("годов", Unit::Year),
    ("лет", Unit::Year),
    ("годик", Unit::Year),
    ("годика", Unit::Year),
    ("годиков", Unit::Year),
];

const WEEKDAY_DICTIONARY: Dictionary<f64> = &[
    ("воскресенье", 0.0),
    ("воскресенья", 0.0),
    ("вск", 0.0),
    ("вск.", 0.0),
    ("понедельник", 1.0),
    ("понедельника", 1.0),
    ("пн", 1.0),
    ("пн.", 1.0),
    ("вторник", 2.0),
    ("вторника", 2.0),
    ("вт", 2.0),
    ("вт.", 2.0),
    ("среда", 3.0),
    ("среды", 3.0),
    ("среду", 3.0),
    ("ср", 3.0),
    ("ср.", 3.0),
    ("четверг", 4.0),
    ("четверга", 4.0),
    ("чт", 4.0),
    ("чт.", 4.0),
    ("пятница", 5.0),
    ("пятницу", 5.0),
    ("пятницы", 5.0),
    ("пт", 5.0),
    ("пт.", 5.0),
    ("суббота", 6.0),
    ("субботу", 6.0),
    ("субботы", 6.0),
    ("сб", 6.0),
    ("сб.", 6.0),
];

/// `NUMBER_PATTERN`
fn number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]+|[0-9]+\.[0-9]+|пол|несколько|пар(?:ы|у)|\s{{0,3}})",
        match_any_pattern(INTEGER_WORD_DICTIONARY)
    )
}

fn parse_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    if let Some(value) = look_up(INTEGER_WORD_DICTIONARY, &number) {
        value
    } else if number.contains("несколько") {
        3.0
    } else if number.contains("пол") {
        0.5
    } else if number.contains("пар") {
        2.0
    } else if number.is_empty() {
        1.0
    } else {
        parse_float(&number)
    }
}

/// `ORDINAL_NUMBER_PATTERN`
fn ordinal_number_pattern() -> String {
    format!(
        r"(?:{}|[0-9]{{1,2}}(?:го|ого|е|ое)?)",
        match_any_pattern(ORDINAL_WORD_DICTIONARY)
    )
}

fn parse_ordinal_number_pattern(text: &str) -> f64 {
    let number = text.to_lowercase();
    look_up(ORDINAL_WORD_DICTIONARY, &number).unwrap_or_else(|| parse_int(&number))
}

/// `YEAR_PATTERN`
fn year_pattern() -> String {
    const YEAR: &str = r"(?:\s+(?:году|года|год|г|г.))?";
    format!(r"(?:[1-9][0-9]{{0,3}}{YEAR}\s*(?:н.э.|до н.э.|н. э.|до н. э.)|[1-2][0-9]{{3}}{YEAR}|[5-9][0-9]{YEAR})")
}

fn parse_year(text: &str) -> f64 {
    let number = parse_int(text);
    if js!("до н.э.|до н. э.", "i").is_match(text) {
        -number
    } else if js!("н. э.|н.э.", "i").is_match(text) {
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
fn time_units_pattern() -> String {
    repeated_timeunit_pattern(
        r"(?:(?:около|примерно)\s{0,3})?",
        &single_time_unit_pattern(),
        DEFAULT_CONNECTOR_PATTERN,
    )
}

fn parse_duration(text: &str) -> Duration {
    time_units::parse_duration(text, js!(&single_time_unit_pattern(), "i"), true, |found| {
        let unit = look_up(TIME_UNIT_DICTIONARY, &found.group(2).to_lowercase())?;
        Some((unit, parse_number_pattern(found.group(1))))
    })
}

/// `AbstractParserWithLeftBoundaryChecking`
fn with_left_boundary(
    pattern: &str,
    extract: impl Fn(&Context<'_>, &mut Match) -> Option<ParsingResult> + Send + Sync + 'static,
) -> Parser {
    Parser::with_left_boundary(LEFT_BOUNDARY, pattern, FLAGS, extract)
}

/// `AbstractParserWithLeftRightBoundaryChecking`
fn with_left_right_boundary(
    pattern: &str,
    extract: impl Fn(&Context<'_>, &mut Match) -> Option<ParsingResult> + Send + Sync + 'static,
) -> Parser {
    with_left_boundary(&format!("{pattern}{RIGHT_BOUNDARY}"), extract)
}

/// `createCasualConfiguration()`
pub fn casual() -> Chrono {
    let mut chrono = include_common_configuration(
        vec![
            slash_date_format::parser(true),
            time_unit_within_format(),
            month_name_little_endian(),
            weekday(),
            time_expression(),
            time_unit_ago_format(),
        ],
        vec![
            merge_date_time(|between| js!(r"^\s*(T|в|,|-)?\s*$").is_match(between)),
            merge_date_range(|between| js!(r"^\s*(и до|и по|до|по|-)\s*$", "i").is_match(between)),
        ],
    );
    let first = [
        time_unit_casual_relative_format(),
        relative_date_format(),
        month_name(),
        casual_time(),
        casual_date(),
    ];
    chrono.parsers.splice(0..0, first);
    chrono
}

/// `RUCasualDateParser`
fn casual_date() -> Parser {
    const PATTERN: &str = r"(?:с|со)?\s*(сегодня|вчера|завтра|послезавтра|послепослезавтра|позапозавчера|позавчера)";
    with_left_right_boundary(PATTERN, |context, found| {
        let reference = &context.reference;
        let components = match found.group(1).to_lowercase().as_str() {
            "сегодня" => references::today(reference),
            "вчера" => references::yesterday(reference),
            "завтра" => references::tomorrow(reference),
            "послезавтра" => references::the_day_after(reference, 2.0),
            "послепослезавтра" => references::the_day_after(reference, 3.0),
            "позавчера" => references::the_day_after(reference, -2.0),
            // позапозавчера
            _ => references::the_day_after(reference, -3.0),
        };
        Some(context.result_of(found, components))
    })
}

/// `RUCasualTimeParser`. chrono-node reads the next night (`следующей ночью`) as any other one, because a later
/// condition of it takes every text that ends with `ночью`.
fn casual_time() -> Parser {
    const PATTERN: &str = r"(сейчас|прошлым\s*вечером|прошлой\s*ночью|следующей\s*ночью|сегодня\s*ночью|этой\s*ночью|ночью|этим утром|утром|утра|в\s*полдень|вечером|вечера|в\s*полночь)";
    with_left_right_boundary(PATTERN, |context, found| {
        let reference = &context.reference;
        let text = found.text().to_lowercase();
        let components = if text == "сейчас" {
            references::now(reference)
        } else if text == "вечером" || text == "вечера" {
            references::evening(reference, 20.0)
        } else if text.ends_with("утром") || text.ends_with("утра") {
            references::morning(reference, 6.0)
        } else if text.ends_with("полдень") {
            references::noon(reference)
        } else if text.starts_with("прошлой") {
            references::last_night(reference, 0.0)
        } else if text.starts_with("прошлым") {
            references::yesterday_evening(reference, 20.0)
        } else {
            references::midnight(reference)
        };
        Some(context.result_of(found, components))
    })
}

/// `RUMonthNameLittleEndianParser`
fn month_name_little_endian() -> Parser {
    const READER: MonthNameReader = MonthNameReader {
        months: MONTH_DICTIONARY,
        parse_day: parse_ordinal_number_pattern,
        parse_year,
    };
    let ordinal = ordinal_number_pattern();
    let month = match_any_pattern(MONTH_DICTIONARY);
    let year = year_pattern();
    let pattern = format!(
        r"(?:с)?\s*({ordinal})(?:\s{{0,3}}(?:по|-|–|до)?\s{{0,3}}({ordinal}))?(?:-|\/|\s{{0,3}}(?:of)?\s{{0,3}})({month})(?:(?:-|\/|,?\s{{0,3}})({year}(?![^\s]\d)))?"
    );
    with_left_right_boundary(&pattern, |context, found| READER.read_little_endian(context, found))
}

/// `RUMonthNameParser`
fn month_name() -> Parser {
    const MONTH_NAME_GROUP: usize = 2;
    const YEAR_GROUP: usize = 3;
    let pattern = format!(
        r"((?:в)\s*)?({})\s*(?:[,-]?\s*({})?)?(?=[^\s\w]|\s+[^0-9]|\s+$|$)",
        match_any_pattern(MONTH_DICTIONARY),
        year_pattern()
    );
    with_left_boundary(&pattern, |context, found| {
        let name = found.group(MONTH_NAME_GROUP).to_lowercase();
        // An abbreviation alone may be another word
        if length(found.text()) <= 3 && look_up(FULL_MONTH_NAME_DICTIONARY, &name).is_none() {
            return None;
        }
        let year = found.truthy(YEAR_GROUP).map(parse_year);
        let components = month_components(context, year, month_of(MONTH_DICTIONARY, &name));
        Some(context.result_of(found, components))
    })
}

/// `RURelativeDateFormatParser`
fn relative_date_format() -> Parser {
    let pattern = format!(
        r"(в прошлом|на прошлой|на следующей|в следующем|на этой|в этом)\s*({})",
        match_any_pattern(TIME_UNIT_DICTIONARY)
    );
    with_left_right_boundary(&pattern, |context, found| {
        let unit = look_up(TIME_UNIT_DICTIONARY, &found.group(2).to_lowercase())?;
        Some(match found.group(1).to_lowercase().as_str() {
            "на следующей" | "в следующем" => {
                context.relative_result(found, Duration::of(unit, 1.0))
            }
            "в прошлом" | "на прошлой" => context.relative_result(found, Duration::of(unit, -1.0)),
            // на этой, в этом
            _ => context.result_of(found, present_period(context, Some(unit))),
        })
    })
}

/// `RUTimeExpressionParser`
fn time_expression() -> Parser {
    TimeExpression {
        left_boundary: r"(^|\s|T|(?:[^\p{L}\p{N}_]))",
        primary_prefix: r"(?:(?:в|с)\s*)??",
        primary_suffix: r"(?:\s*(?:утра|вечера|после полудня))?(?!\/)(?=[^\p{L}\p{N}_]|$)",
        following_phase: r"\s*(?:\-|\–|\~|\〜|до|и|по|\?)\s*",
        flags: FLAGS,
        extract_primary: |context, found| {
            let mut components = extract_primary_time_components(context, found)?;
            read_part_of_day(&mut components, found.text(), ["вечера", "после полудня", "утра"]);
            Some(components)
        },
        ..TimeExpression::BASE
    }
    .parser()
}

/// `RUTimeUnitAgoFormatParser`
fn time_unit_ago_format() -> Parser {
    let pattern = format!(r"({})\s{{0,5}}назад(?=(?:\W|$))", time_units_pattern());
    with_left_boundary(&pattern, |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1)).reverse()))
    })
}

/// `RUTimeUnitCasualRelativeFormatParser`
fn time_unit_casual_relative_format() -> Parser {
    let pattern = format!(
        r"(эти|последние|прошлые|следующие|после|спустя|через|\+|-)\s*({})",
        time_units_pattern()
    );
    with_left_right_boundary(&pattern, |context, found| {
        let duration = parse_duration(found.group(2));
        let duration = match found.group(1).to_lowercase().as_str() {
            "последние" | "прошлые" | "-" => duration.reverse(),
            _ => duration,
        };
        Some(context.relative_result(found, duration))
    })
}

/// `RUTimeUnitWithinFormatParser`
fn time_unit_within_format() -> Parser {
    let pattern = format!(
        r"(?:в течение|в течении)\s*(?:(?:около|примерно)\s*(?:~\s*)?)?({})",
        time_units_pattern()
    );
    with_left_right_boundary(&pattern, |context, found| {
        Some(context.relative_result(found, parse_duration(found.group(1))))
    })
}

/// `RUWeekdayParser`
fn weekday() -> Parser {
    const PREFIX_GROUP: usize = 1;
    const WEEKDAY_GROUP: usize = 2;
    const POSTFIX_GROUP: usize = 3;
    let pattern = format!(
        r"(?:(?:,|\(|（)\s*)?(?:в\s*?)?(?:(эту|этот|прошлый|прошлую|следующий|следующую|следующего)\s*)?({})(?:\s*(?:,|\)|）))?(?:\s*на\s*(этой|прошлой|следующей)\s*неделе)?",
        match_any_pattern(WEEKDAY_DICTIONARY)
    );
    with_left_right_boundary(&pattern, |context, found| {
        let weekday = look_up(WEEKDAY_DICTIONARY, &found.group(WEEKDAY_GROUP).to_lowercase())?;
        let modifier = found.truthy(PREFIX_GROUP).or_else(|| found.truthy(POSTFIX_GROUP));
        let modifier = match modifier.unwrap_or_default().to_lowercase().as_str() {
            "прошлый" | "прошлую" | "прошлой" => Some(Modifier::Last),
            "следующий" | "следующую" | "следующей" | "следующего" => {
                Some(Modifier::Next)
            }
            "этот" | "эту" | "этой" => Some(Modifier::This),
            _ => None,
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}
