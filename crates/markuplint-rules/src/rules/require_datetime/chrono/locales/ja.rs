//! chrono-node `locales/ja/`: Japanese.

use super::super::calculation::weekdays::Modifier;
use super::super::calculation::years::{find_most_likely_ad_year, find_year_closest_to_ref};
use super::super::common::casual_references as references;
use super::super::common::month_name::date_components;
use super::super::common::refiners::{assign_weekday, merge_date_range, merge_date_time, merging_refiner};
use super::super::common::{WEEKDAY_REFINER, include_common_configuration};
use super::super::pattern::{Dictionary, Match, js, look_up, match_words, parse_int, regex};
use super::super::results::{AM, Component, PM, ParsingComponents};
use super::super::{Chrono, Context, Parser, Refiner};

const NUMBER: Dictionary<f64> = &[
    ("零", 0.0),
    ("〇", 0.0),
    ("一", 1.0),
    ("二", 2.0),
    ("三", 3.0),
    ("四", 4.0),
    ("五", 5.0),
    ("六", 6.0),
    ("七", 7.0),
    ("八", 8.0),
    ("九", 9.0),
    ("十", 10.0),
];

const WEEKDAY_OFFSET: Dictionary<f64> = &[
    ("日", 0.0),
    ("月", 1.0),
    ("火", 2.0),
    ("水", 3.0),
    ("木", 4.0),
    ("金", 5.0),
    ("土", 6.0),
];

/// `parseInt(toHankaku(text))`. Of the characters that `toHankaku()` replaces, the patterns let the digits and the
/// slash through.
fn parse_int_of_any_width(text: &str) -> f64 {
    let narrow: String = text
        .chars()
        .map(|c| match c {
            '０'..='９' => char::from(b'0' + (u32::from(c) - u32::from('０')) as u8),
            _ => c,
        })
        .collect();
    parse_int(&narrow)
}

/// `jaStringToNumber()`
fn ja_string_to_number(text: &str) -> f64 {
    text.chars().fold(0.0, |number, c| {
        let digit = look_up(NUMBER, c.encode_utf8(&mut [0; 4])).unwrap_or(f64::NAN);
        if c != '十' {
            number + digit
        } else if number == 0.0 {
            digit
        } else {
            number * digit
        }
    })
}

/// A number in digits of any width, or in Chinese numerals.
fn read_number(text: &str) -> f64 {
    let number = parse_int_of_any_width(text);
    if number.is_nan() {
        ja_string_to_number(text)
    } else {
        number
    }
}

/// `createCasualConfiguration()`
pub fn casual() -> Chrono {
    let mut chrono = include_common_configuration(
        vec![
            standard(),
            weekday(),
            weekday_with_parentheses(),
            slash_date_format(),
            time_expression(),
        ],
        vec![
            merge_weekday_component(),
            merge_date_time(|between| js!(r"^\s*(の)?\s*$", "i").is_match(between)),
            merge_date_range(|between| js!(r"^\s*(から|－|ー|-|～|~)\s*$", "i").is_match(between)),
        ],
    );
    chrono.parsers.insert(0, casual_date());
    // The weekday comes after the date in Japanese
    drop(chrono.refiners.remove(WEEKDAY_REFINER));
    chrono
}

/// `JPCasualDateParser`
fn casual_date() -> Parser {
    const PATTERN: &str =
        "今日|きょう|本日|ほんじつ|昨日|きのう|明日|あした|今夜|こんや|今夕|こんゆう|今晩|こんばん|今朝|けさ";
    Parser::new(regex(PATTERN, "i"), |context, found| {
        let reference = &context.reference;
        let components = match found.text() {
            "昨日" | "きのう" => references::yesterday(reference),
            "明日" | "あした" => references::tomorrow(reference),
            "今日" | "きょう" | "本日" | "ほんじつ" => references::today(reference),
            text => {
                let (hour, meridiem) = if matches!(text, "今朝" | "けさ") {
                    (6.0, AM)
                } else {
                    (22.0, PM)
                };
                let mut components = context.components();
                components.imply(Component::Hour, hour);
                components.assign(Component::Meridiem, meridiem);
                let date = reference.date();
                components.assign(Component::Day, date.date());
                components.assign(Component::Month, date.month() + 1.0);
                components.assign(Component::Year, date.full_year());
                components
            }
        };
        Some(context.result_of(found, components))
    })
}

/// `JPSlashDateFormatParser`
fn slash_date_format() -> Parser {
    const PATTERN: &str =
        r"([0-9０-９]{4}[\/|\／])?([0-1０-１]{0,1}[0-9０-９]{1})(?:[\/|\／]([0-3０-３]{0,1}[0-9０-９]{1}))";
    const YEAR_GROUP: usize = 1;
    const MONTH_GROUP: usize = 2;
    const DAY_GROUP: usize = 3;
    Parser::new(regex(PATTERN, "i"), |context, found| {
        let month = parse_int_of_any_width(found.group(MONTH_GROUP));
        let day = parse_int_of_any_width(found.group(DAY_GROUP));
        if !(1.0..=12.0).contains(&month) || !(1.0..=31.0).contains(&day) {
            return None;
        }
        let year = found
            .truthy(YEAR_GROUP)
            .map(|year| find_most_likely_ad_year(parse_int_of_any_width(year)));
        Some(context.result_of(found, date_components(context, year, month, day)))
    })
}

/// `JPStandardParser`
fn standard() -> Parser {
    const PATTERN: &str =
        r"(?:(?:([同今本])|((昭和|平成|令和)?([0-9０-９]{1,4}|元)))年\s*)?([0-9０-９]{1,2})月\s*([0-9０-９]{1,2})日";
    const SPECIAL_YEAR_GROUP: usize = 1;
    const TYPICAL_YEAR_GROUP: usize = 2;
    const ERA_GROUP: usize = 3;
    const YEAR_NUMBER_GROUP: usize = 4;
    const MONTH_GROUP: usize = 5;
    const DAY_GROUP: usize = 6;
    Parser::new(regex(PATTERN, "i"), |context, found| {
        let month = parse_int_of_any_width(found.group(MONTH_GROUP));
        let day = parse_int_of_any_width(found.group(DAY_GROUP));
        let mut components = context
            .components()
            .with(Component::Day, day)
            .with(Component::Month, month);
        if found.truthy(SPECIAL_YEAR_GROUP).is_some() {
            components.assign(Component::Year, context.reference.date().full_year());
        }
        if found.truthy(TYPICAL_YEAR_GROUP).is_some() {
            let year = match found.group(YEAR_NUMBER_GROUP) {
                "元" => 1.0,
                number => parse_int_of_any_width(number),
            };
            let era = match found.group(ERA_GROUP) {
                "令和" => 2018.0,
                "平成" => 1988.0,
                "昭和" => 1925.0,
                _ => 0.0,
            };
            components.assign(Component::Year, year + era);
        } else {
            let year = find_year_closest_to_ref(&context.reference.instant, day, month);
            components.imply(Component::Year, year);
        }
        Some(context.result_of(found, components))
    })
}

const AM_PM_HOUR_GROUP_1: usize = 1;
const HOUR_GROUP: usize = 2;
const MINUTE_GROUP: usize = 3;
const SECOND_GROUP: usize = 4;
const AM_PM_HOUR_GROUP_2: usize = 5;

/// The pattern of a time after `prefix`, with `hour_unit` after the hour.
fn time_pattern(prefix: &str, hour_unit: &str) -> String {
    let numerals: String = NUMBER.iter().map(|(numeral, _)| *numeral).collect();
    format!(
        r"{prefix}(?:(午前|午後|A.M.|P.M.|AM|PM))?(?:[\s,，、]*)(?:([0-9０-９]+|[{numerals}]+)(?:\s*)(?:{hour_unit}|:|：)(?:\s*)([0-9０-９]+|半|[{numerals}]+)?(?:\s*)(?:分|:|：)?(?:\s*)([0-9０-９]+|[{numerals}]+)?(?:\s*)(?:秒)?)(?:\s*(A.M.|P.M.|AM?|PM?))?"
    )
}

/// `JPTimeExpressionParser`
fn time_expression() -> Parser {
    let second_pattern = regex(&time_pattern(r"(?:^\s*(?:から|\-|\–|\－|\~|\〜)\s*)", "時"), "i");
    Parser::with_word_boundary(&time_pattern("", "時(?!間)"), "i", move |context, found| {
        if context.follows_word_character(found.index) {
            return None;
        }
        let Some(start) = create_time_components(context, found) else {
            found.index = found.end();
            return None;
        };
        let mut result = context.result_of(found, start);
        let after = result.text_end();
        let Some(second) = Match::find(&second_pattern, context.text_from(after), after) else {
            return Some(result);
        };
        result.text.push_str(second.text());
        let mut end = create_time_components(context, &second)?;
        let start = &result.start;
        if !end.is_certain(Component::Meridiem) && start.is_certain(Component::Meridiem) {
            let meridiem = start.number(Component::Meridiem);
            end.imply(Component::Meridiem, meridiem);
            if meridiem == PM {
                let end_hour = end.number(Component::Hour);
                if start.number(Component::Hour) - 12.0 > end_hour {
                    end.imply(Component::Meridiem, AM);
                } else if end_hour < 12.0 {
                    end.assign(Component::Hour, end_hour + 12.0);
                }
            }
        }
        if end.date().time() < start.date().time() {
            end.add_days_as_implied(1.0);
        }
        result.end = Some(end);
        Some(result)
    })
}

/// `createTimeComponents()`
fn create_time_components(context: &Context<'_>, found: &Match) -> Option<ParsingComponents> {
    let mut components = context.components();
    let mut hour = read_number(found.group(HOUR_GROUP));
    if hour > 24.0 {
        return None;
    }
    if let Some(minute) = found.truthy(MINUTE_GROUP) {
        let minute = if minute == "半" { 30.0 } else { read_number(minute) };
        if minute >= 60.0 {
            return None;
        }
        components.assign(Component::Minute, minute);
    }
    if let Some(second) = found.truthy(SECOND_GROUP) {
        let second = read_number(second);
        if second >= 60.0 {
            return None;
        }
        components.assign(Component::Second, second);
    }
    let mut meridiem = None;
    if let Some(am_pm) = found.get(AM_PM_HOUR_GROUP_1).or_else(|| found.get(AM_PM_HOUR_GROUP_2)) {
        if hour > 12.0 {
            return None;
        }
        if am_pm == "午前" || am_pm.starts_with(['a', 'A']) {
            meridiem = Some(AM);
            if hour == 12.0 {
                hour = 0.0;
            }
        } else {
            meridiem = Some(PM);
            if hour != 12.0 {
                hour += 12.0;
            }
        }
    }
    components.assign(Component::Hour, hour);
    if let Some(meridiem) = meridiem {
        components.assign(Component::Meridiem, meridiem);
    } else {
        components.imply(Component::Meridiem, if hour < 12.0 { AM } else { PM });
    }
    Some(components)
}

/// `JPWeekdayParser`
fn weekday() -> Parser {
    let pattern = format!(
        "((?<prefix>前の|次の|今週))?(?<weekday>{})(?:曜日|曜)",
        match_words(WEEKDAY_OFFSET)
    );
    Parser::new(regex(&pattern, "i"), |context, found| {
        let weekday = look_up(WEEKDAY_OFFSET, found.named("weekday")?)?;
        let modifier = match found.named("prefix") {
            Some("前の") => Some(Modifier::Last),
            Some("次の") => Some(Modifier::Next),
            Some("今週") => Some(Modifier::This),
            _ => None,
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}

/// `JPWeekdayWithParenthesesParser`
fn weekday_with_parentheses() -> Parser {
    let pattern = format!(r"(?:\(|\（)(?<weekday>{})(?:\)|\）)", match_words(WEEKDAY_OFFSET));
    Parser::new(regex(&pattern, "i"), |context, found| {
        let weekday = look_up(WEEKDAY_OFFSET, found.named("weekday")?)?;
        Some(context.weekday_result(found, weekday, None))
    })
}

/// `JPMergeWeekdayComponentRefiner`: a weekday after the date that it belongs to (`1月3日(火)`).
fn merge_weekday_component() -> Refiner {
    merging_refiner(
        |between, current, next| {
            current.start.is_certain(Component::Day)
                && next.start.is_only_weekday()
                && !next.start.is_certain(Component::Hour)
                && js!(r"^[,、の]?\s*$").is_match(between)
        },
        |between, current, next| {
            let mut merged = current.clone_values();
            merged.text = format!("{}{between}{}", current.text, next.text);
            assign_weekday(&mut merged, &next);
            merged
        },
    )
}
