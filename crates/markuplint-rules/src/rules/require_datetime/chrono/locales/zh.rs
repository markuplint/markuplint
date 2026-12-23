//! chrono-node `locales/zh/`: Chinese, in traditional (`hant`) and simplified (`hans`) characters. The parsers of the
//! two are the same but for the characters that they name.

use super::super::calculation::duration::{Duration, Unit, add_duration};
use super::super::calculation::{assign_similar_date, imply_similar_date};
use super::super::common::refiners::{merge_date_range, merge_date_time};
use super::super::common::specific_time::{after_noon, before_noon};
use super::super::common::{TIMEZONE_OFFSET_REFINER, include_common_configuration};
use super::super::date::JsDate;
use super::super::pattern::{Dictionary, Match, js, look_up, match_words, parse_int, regex};
use super::super::results::{AM, Component, PM, ParsingComponents};
use super::super::{Chrono, Context, Parser};

/// What the traditional and the simplified characters differ in.
struct Script {
    /// `NUMBER`
    number: Dictionary<f64>,
    /// The most characters that a number of a date has
    date_number_length: u8,
    /// The unit after a day of the month
    day_unit: &'static str,
    /// `from`, before a time
    from: &'static str,
    /// The day before the part of it
    day: &'static str,
    /// The part of the day after a time
    part_of_day: &'static str,
    /// `o'clock`
    hour_unit: &'static str,
    /// The first characters of the parts of the day before noon
    before_noon: &'static str,
    /// The first characters of the parts of the day after noon
    after_noon: &'static str,
    /// `half` and `some`, before a unit of time
    amount: &'static str,
    /// The unit of an amount of time that is to pass, in a group
    deadline: &'static str,
    /// The words that tell a week from another
    relation: &'static str,
    /// `week`
    week: &'static str,
}

const HANT: Script = Script {
    number: &[
        ("零", 0.0),
        ("一", 1.0),
        ("二", 2.0),
        ("兩", 2.0),
        ("三", 3.0),
        ("四", 4.0),
        ("五", 5.0),
        ("六", 6.0),
        ("七", 7.0),
        ("八", 8.0),
        ("九", 9.0),
        ("十", 10.0),
        ("廿", 20.0),
        ("卅", 30.0),
    ],
    date_number_length: 2,
    day_unit: "日|號",
    from: "由|從|自",
    day: "今|明|前|大前|後|大後|聽|昨|尋|琴",
    part_of_day: "上(?:午|晝)|朝(?:早)|早(?:上)|下(?:午|晝)|晏(?:晝)|晚(?:上)|夜(?:晚)?|中(?:午)|凌(?:晨)",
    hour_unit: "點|時",
    before_noon: "上朝早凌",
    after_noon: "下晏晚",
    amount: "半|幾",
    deadline: "(?:個)?(秒(?:鐘)?|分鐘|小時|鐘|日|天|星期|禮拜|月|年)(?:(?:之|過)?後|(?:之)?內)",
    relation: "(?<prefix>上|今|下|這|呢)(?:個)?",
    week: "星期|禮拜|週",
};

const HANS: Script = Script {
    number: &[
        ("零", 0.0),
        ("〇", 0.0),
        ("一", 1.0),
        ("二", 2.0),
        ("两", 2.0),
        ("三", 3.0),
        ("四", 4.0),
        ("五", 5.0),
        ("六", 6.0),
        ("七", 7.0),
        ("八", 8.0),
        ("九", 9.0),
        ("十", 10.0),
    ],
    date_number_length: 3,
    day_unit: "日|号",
    from: "从|自",
    day: "今|明|前|大前|后|大后|昨",
    part_of_day: "上(?:午)|早(?:上)|下(?:午)|晚(?:上)|夜(?:晚)?|中(?:午)|凌(?:晨)",
    hour_unit: "点|时",
    before_noon: "上早凌",
    after_noon: "下晚",
    amount: "半|几",
    deadline: "(?:个)?(秒(?:钟)?|分钟|小时|钟|日|天|星期|礼拜|月|年)(?:(?:之|过)?后|(?:之)?内)",
    relation: "(?<prefix>上|下|这)(?:个)?",
    week: "星期|礼拜|周",
};

const WEEKDAY_OFFSET: Dictionary<f64> = &[
    ("天", 0.0),
    ("日", 0.0),
    ("一", 1.0),
    ("二", 2.0),
    ("三", 3.0),
    ("四", 4.0),
    ("五", 5.0),
    ("六", 6.0),
];

impl Script {
    /// `Object.keys(NUMBER).join("")`, the characters of a class
    fn digits(&self) -> String {
        self.number.iter().map(|(digit, _)| *digit).collect()
    }

    fn digit(&self, digit: char) -> f64 {
        look_up(self.number, digit.encode_utf8(&mut [0; 4])).unwrap_or(f64::NAN)
    }

    /// `parseInt()`, or `zhStringToNumber()` of a number that is not in ASCII digits.
    fn read_number(&self, text: &str) -> f64 {
        let number = parse_int(text);
        if !number.is_nan() {
            return number;
        }
        text.chars().fold(0.0, |number, digit| match digit {
            '十' if number != 0.0 => number * 10.0,
            _ => number + self.digit(digit),
        })
    }

    /// `parseInt()`, or `zhStringToYear()` of a year that is not in ASCII digits.
    fn read_year(&self, text: &str) -> f64 {
        let year = parse_int(text);
        if !year.is_nan() {
            return year;
        }
        let digits: String = text.chars().map(|digit| self.digit(digit).to_string()).collect();
        parse_int(&digits)
    }
}

/// `createCasualConfiguration()`
pub fn casual() -> Chrono {
    let mut chrono = include_common_configuration(
        vec![
            date(&HANT),
            date(&HANS),
            relation_weekday(&HANT),
            relation_weekday(&HANS),
            weekday(&HANT),
            weekday(&HANS),
            time_expression(&HANT),
            time_expression(&HANS),
            deadline_format(&HANT),
            deadline_format(&HANS),
        ],
        vec![
            merge_date_range(|between| js!(r"^\s*(至|到|\-|\~|～|－|ー)\s*$", "i").is_match(between)),
            merge_date_time(|between| js!(r"^\s*$", "i").is_match(between)),
        ],
    );
    drop(chrono.refiners.remove(TIMEZONE_OFFSET_REFINER));
    chrono.parsers.insert(0, casual_date());
    chrono
}

/// How many days after the present one a word for a day is.
fn days_after_today(day: &str) -> f64 {
    match day {
        "明" | "聽" => 1.0,
        "昨" | "尋" | "琴" => -1.0,
        "前" => -2.0,
        "大前" => -3.0,
        "後" | "后" => 2.0,
        "大後" | "大后" => 3.0,
        // 今
        _ => 0.0,
    }
}

/// The same for the day of a part of it (`明早`): just after midnight, tomorrow is still the present day.
fn days_after_tonight(context: &Context<'_>, day: &str) -> f64 {
    let days = days_after_today(day);
    if days == 1.0 && context.reference.date().hours() <= 1.0 {
        0.0
    } else {
        days
    }
}

/// `ZHHantCasualDateParser`
fn casual_date() -> Parser {
    const NOW_GROUP: usize = 1;
    const DAY_GROUP_1: usize = 2;
    const TIME_GROUP_1: usize = 3;
    const TIME_GROUP_2: usize = 4;
    const DAY_GROUP_3: usize = 5;
    const TIME_GROUP_3: usize = 6;
    let Script { day, part_of_day, .. } = HANT;
    let pattern = format!(
        r"(而家|立(?:刻|即)|即刻)|({day})(早|朝|晚)|({part_of_day})|({day})(?:日|天)(?:[\s|,|，]*)(?:({part_of_day}))?"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let mut components = context.components();
        let mut date = context.reference.date();
        if found.truthy(NOW_GROUP).is_some() {
            for (component, value) in [
                (Component::Hour, date.hours()),
                (Component::Minute, date.minutes()),
                (Component::Second, date.seconds()),
                (Component::Millisecond, date.milliseconds()),
            ] {
                components.imply(component, value);
            }
        } else if let Some(day) = found.truthy(DAY_GROUP_1).or_else(|| found.truthy(DAY_GROUP_3)) {
            date.add_days(days_after_tonight(context, day));
        }
        let part_of_day = [TIME_GROUP_1, TIME_GROUP_2, TIME_GROUP_3]
            .iter()
            .find_map(|group| found.truthy(*group)?.chars().next());
        let time = match part_of_day {
            Some('早' | '朝' | '上') => Some((6.0, None)),
            Some('下' | '晏') => Some((15.0, Some(PM))),
            Some('中') => Some((12.0, Some(PM))),
            Some('夜' | '晚') => Some((22.0, Some(PM))),
            Some('凌') => Some((0.0, None)),
            _ => None,
        };
        if let Some((hour, meridiem)) = time {
            components.imply(Component::Hour, hour);
            if let Some(meridiem) = meridiem {
                components.imply(Component::Meridiem, meridiem);
            }
        }
        assign_similar_date(&mut components, &date);
        Some(context.result_of(found, components))
    })
}

/// `ZHHantDateParser` and `ZHHansDateParser`
fn date(script: &'static Script) -> Parser {
    const YEAR_GROUP: usize = 1;
    const MONTH_GROUP: usize = 2;
    const DAY_GROUP: usize = 3;
    let digits = script.digits();
    let Script {
        date_number_length: length,
        day_unit,
        ..
    } = script;
    let pattern = format!(
        r"(\d{{2,4}}|[{digits}]{{4}}|[{digits}]{{2}})?(?:\s*)(?:年)?(?:[\s|,|，]*)(\d{{1,2}}|[{digits}]{{1,{length}}})(?:\s*)(?:月)(?:\s*)(\d{{1,2}}|[{digits}]{{1,{length}}})?(?:\s*)(?:{day_unit})?"
    );
    Parser::with_left_boundary("()", &pattern, "", |context, found| {
        let today = context.reference.date();
        let mut components = context
            .components()
            .with(Component::Month, script.read_number(found.group(MONTH_GROUP)));
        if let Some(day) = found.truthy(DAY_GROUP) {
            components.assign(Component::Day, script.read_number(day));
        } else {
            components.imply(Component::Day, today.date());
        }
        if let Some(year) = found.truthy(YEAR_GROUP) {
            components.assign(Component::Year, script.read_year(year));
        } else {
            components.imply(Component::Year, today.full_year());
        }
        Some(context.result_of(found, components))
    })
}

/// `ZHHantDeadlineFormatParser` and `ZHHansDeadlineFormatParser`
fn deadline_format(script: &'static Script) -> Parser {
    const NUMBER_GROUP: usize = 1;
    const UNIT_GROUP: usize = 2;
    let pattern = format!(
        r"(\d+|[{}]+|{})(?:\s*){}",
        script.digits(),
        script.amount,
        script.deadline
    );
    Parser::with_left_boundary("()", &pattern, "i", |context, found| {
        let number = match found.group(NUMBER_GROUP) {
            "幾" | "几" => 3.0,
            "半" => 0.5,
            number => script.read_number(number),
        };
        let unit = match found.group(UNIT_GROUP).chars().next()? {
            '日' | '天' => Unit::Day,
            '星' | '禮' | '礼' => Unit::Week,
            '月' => Unit::Month,
            '年' => Unit::Year,
            '秒' => Unit::Second,
            '分' => Unit::Minute,
            // 小時, 鐘
            _ => Unit::Hour,
        };
        let mut components = context.components();
        let date = add_duration(&context.reference.date(), &mut Duration::of(unit, number));
        if matches!(unit, Unit::Day | Unit::Week | Unit::Month | Unit::Year) {
            assign_similar_date(&mut components, &date);
        } else {
            imply_similar_date(&mut components, &date);
            components.assign(Component::Hour, date.hours());
            components.assign(Component::Minute, date.minutes());
            components.assign(Component::Second, date.seconds());
        }
        Some(context.result_of(found, components))
    })
}

/// `ZHHantRelationWeekdayParser` and `ZHHansRelationWeekdayParser`
fn relation_weekday(script: &'static Script) -> Parser {
    let pattern = format!(
        "{}(?:{})(?<weekday>{})",
        script.relation,
        script.week,
        match_words(WEEKDAY_OFFSET)
    );
    Parser::with_word_boundary(&pattern, "", |context, found| {
        let weekday = look_up(WEEKDAY_OFFSET, found.named("weekday")?)?;
        let mut components = context.components().with(Component::Weekday, weekday);
        let mut date = context.reference.date();
        let days = weekday - date.day();
        match found.named("prefix")? {
            "上" => {
                date.add_days(days - 7.0);
                assign_similar_date(&mut components, &date);
            }
            "下" => {
                date.add_days(days + 7.0);
                assign_similar_date(&mut components, &date);
            }
            // The present week
            _ => {
                date.add_days(days);
                imply_similar_date(&mut components, &date);
            }
        }
        Some(context.result_of(found, components))
    })
}

/// `ZHHantWeekdayParser` and `ZHHansWeekdayParser`: the nearest day with the name
fn weekday(script: &'static Script) -> Parser {
    let pattern = format!("(?:{})(?<weekday>{})", script.week, match_words(WEEKDAY_OFFSET));
    Parser::with_word_boundary(&pattern, "", |context, found| {
        let weekday = look_up(WEEKDAY_OFFSET, found.named("weekday")?)?;
        let mut components = context.components().with(Component::Weekday, weekday);
        let mut date = context.reference.date();
        let days = weekday - date.day();
        date.add_days(match days {
            4.0.. => days - 7.0,
            ..=-4.0 => days + 7.0,
            _ => days,
        });
        imply_similar_date(&mut components, &date);
        Some(context.result_of(found, components))
    })
}

const DAY_GROUP_1: usize = 1;
const ZH_AM_PM_HOUR_GROUP_1: usize = 2;
const ZH_AM_PM_HOUR_GROUP_2: usize = 3;
const DAY_GROUP_3: usize = 4;
const ZH_AM_PM_HOUR_GROUP_3: usize = 5;
const HOUR_GROUP: usize = 6;
const MINUTE_GROUP: usize = 7;
const SECOND_GROUP: usize = 8;
const AM_PM_HOUR_GROUP: usize = 9;

/// `ZHHantTimeExpressionParser` and `ZHHansTimeExpressionParser`
fn time_expression(script: &'static Script) -> Parser {
    let digits = script.digits();
    let Script {
        from,
        day,
        part_of_day,
        hour_unit,
        ..
    } = script;
    let time = format!(
        r"(?:({day})(早|朝|晚)|({part_of_day})|({day})(?:日|天)(?:[\s,，]*)(?:({part_of_day}))?)?(?:[\s,，]*)(?:(\d+|[{digits}]+)(?:\s*)(?:{hour_unit}|:|：)(?:\s*)(\d+|半|正|整|[{digits}]+)?(?:\s*)(?:分|:|：)?(?:\s*)(\d+|[{digits}]+)?(?:\s*)(?:秒)?)(?:\s*(A.M.|P.M.|AM?|PM?))?"
    );
    let second_pattern = regex(&format!(r"(?:^\s*(?:到|至|\-|\–|\~|\〜)\s*){time}"), "i");
    Parser::with_left_boundary("()", &format!("(?:{from})?{time}"), "i", move |context, found| {
        if context.follows_word_character(found.index) {
            return None;
        }
        let today = context.reference.date();
        let start_day = read_day(context, found);
        let mut start = context.components();
        set_day(&mut start, start_day.as_ref(), &today);
        let (hour, meridiem) = read_time(script, found, &mut start)?;
        start.assign(Component::Hour, hour);
        if let Some(meridiem) = meridiem {
            start.assign(Component::Meridiem, meridiem);
        } else {
            start.imply(Component::Meridiem, AM);
        }
        let mut result = context.result_of(found, start);

        let after = result.text_end();
        let Some(second) = Match::find(&second_pattern, context.text_from(after), after) else {
            return Some(result);
        };
        let mut end = context.components();
        set_day(
            &mut end,
            read_day(context, &second).as_ref(),
            start_day.as_ref().unwrap_or(&today),
        );
        let (hour, meridiem) = read_time(script, &second, &mut end)?;
        let start = &mut result.start;
        let start_hour = start.number(Component::Hour);
        if let Some(meridiem) = meridiem.filter(|_| {
            // The end of the range may tell the meridiem of its start
            second.truthy(AM_PM_HOUR_GROUP).is_some() && !start.is_certain(Component::Meridiem)
        }) {
            start.imply(Component::Meridiem, meridiem);
            if meridiem == PM && start_hour != 12.0 {
                start.assign(Component::Hour, start_hour + 12.0);
            } else if meridiem == AM && start_hour == 12.0 {
                start.assign(Component::Hour, 0.0);
            }
        }
        end.assign(Component::Hour, hour);
        if let Some(meridiem) = meridiem {
            end.assign(Component::Meridiem, meridiem);
        } else if start.is_certain(Component::Meridiem)
            && start.get(Component::Meridiem) == Some(PM)
            && start_hour > hour
        {
            end.imply(Component::Meridiem, AM);
        }
        if end.date().time() < start.date().time() && !end.is_certain(Component::Day) {
            end.add_days_as_implied(1.0);
        }
        result.text.push_str(second.text());
        result.end = Some(end);
        Some(result)
    })
}

/// The day that the match of a time names.
fn read_day(context: &Context<'_>, found: &Match) -> Option<JsDate> {
    let days = match (found.truthy(DAY_GROUP_1), found.truthy(DAY_GROUP_3)) {
        (Some(day), _) => days_after_tonight(context, day),
        (_, Some(day)) => days_after_today(day),
        _ => return None,
    };
    let mut date = context.reference.date();
    date.add_days(days);
    Some(date)
}

fn set_day(components: &mut ParsingComponents, day: Option<&JsDate>, otherwise: &JsDate) {
    if let Some(day) = day {
        assign_similar_date(components, day);
    } else {
        imply_similar_date(components, otherwise);
    }
}

/// Reads the seconds and the minutes of a match into `components`, and gives the hour of the day and the meridiem.
/// `None` when they are not those of a time.
fn read_time(script: &Script, found: &Match, components: &mut ParsingComponents) -> Option<(f64, Option<f64>)> {
    if let Some(second) = found.truthy(SECOND_GROUP) {
        let second = script.read_number(second);
        if second >= 60.0 {
            return None;
        }
        components.assign(Component::Second, second);
    }
    let mut hour = script.read_number(found.group(HOUR_GROUP));
    let mut minute = 0.0;
    match found.truthy(MINUTE_GROUP) {
        Some("半") => minute = 30.0,
        Some("正" | "整") => {}
        Some(text) => minute = script.read_number(text),
        None if hour > 100.0 => {
            minute = hour % 100.0;
            hour = (hour / 100.0).floor();
        }
        None => {}
    }
    if minute >= 60.0 || hour > 24.0 {
        return None;
    }
    components.assign(Component::Minute, minute);
    let otherwise = (hour, (hour >= 12.0).then_some(PM));
    if let Some(am_pm) = found.truthy(AM_PM_HOUR_GROUP) {
        if hour > 12.0 {
            return None;
        }
        let read = if am_pm.starts_with(['a', 'A']) {
            before_noon
        } else {
            after_noon
        };
        let (hour, meridiem) = read(hour);
        return Some((hour, Some(meridiem)));
    }
    let part_of_day = [ZH_AM_PM_HOUR_GROUP_1, ZH_AM_PM_HOUR_GROUP_2, ZH_AM_PM_HOUR_GROUP_3]
        .iter()
        .find_map(|group| found.truthy(*group)?.chars().next());
    let read = match part_of_day {
        Some(part) if script.before_noon.contains(part) => before_noon,
        Some(part) if script.after_noon.contains(part) => after_noon,
        _ => return Some(otherwise),
    };
    let (hour, meridiem) = read(hour);
    Some((hour, Some(meridiem)))
}
