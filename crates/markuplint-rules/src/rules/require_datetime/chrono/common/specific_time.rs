//! `FRSpecificTimeExpressionParser` and `DESpecificTimeExpressionParser` of chrono-node, which differ in their
//! patterns and in the words for the part of the day.

use super::super::Parser;
use super::super::pattern::{Match, js, parse_int, regex};
use super::super::results::{AM, Component, PM, ParsingComponents};

const LEADING_GROUP: usize = 1;
const HOUR_GROUP: usize = 2;
const MINUTE_GROUP: usize = 3;
const SECOND_GROUP: usize = 4;
const AM_PM_HOUR_GROUP: usize = 5;

/// The hour of the day and the meridiem that a word for the part of the day (in lower case) makes of an hour that is
/// not more than 12.
type ReadPartOfDay = fn(&str, f64) -> (f64, f64);

/// A time with a unit after each number (`8h10m`), or a range of such times.
pub fn parser(first_pattern: &str, second_pattern: &str, read_part_of_day: ReadPartOfDay) -> Parser {
    let second_pattern = regex(second_pattern, "i");
    Parser::new(regex(first_pattern, "i"), move |context, found| {
        let text = &found.text()[found.group(LEADING_GROUP).len()..];
        let start = if js!(r"^\d{4}$").is_match(text) {
            None
        } else {
            extract_time_component(context.components(), found, read_part_of_day)
        };
        let Some(start) = start else {
            found.index = found.end();
            return None;
        };
        let mut result = context.result(found.end_of(LEADING_GROUP), text, start);
        if let Some(second) = Match::find(&second_pattern, context.text_from(found.end()), found.end()) {
            result.end = extract_time_component(result.start.clone_values(), &second, read_part_of_day);
            if result.end.is_some() {
                result.text.push_str(second.text());
            }
        }
        Some(result)
    })
}

/// `extractTimeComponent()`
fn extract_time_component(
    mut components: ParsingComponents,
    found: &Match,
    read_part_of_day: ReadPartOfDay,
) -> Option<ParsingComponents> {
    let mut hour = parse_int(found.group(HOUR_GROUP));
    let minute = found.get(MINUTE_GROUP).map_or(0.0, parse_int);
    if minute >= 60.0 || hour > 24.0 {
        return None;
    }
    let mut meridiem = (hour >= 12.0).then_some(PM);
    if let Some(part_of_day) = found.get(AM_PM_HOUR_GROUP) {
        if hour > 12.0 {
            return None;
        }
        let (read_hour, read_meridiem) = read_part_of_day(&part_of_day.to_lowercase(), hour);
        hour = read_hour;
        meridiem = Some(read_meridiem);
    }
    components.assign(Component::Hour, hour);
    components.assign(Component::Minute, minute);
    if let Some(meridiem) = meridiem {
        components.assign(Component::Meridiem, meridiem);
    } else {
        components.imply(Component::Meridiem, AM);
    }
    if let Some(second) = found.get(SECOND_GROUP) {
        let second = parse_int(second);
        if second >= 60.0 {
            return None;
        }
        components.assign(Component::Second, second);
    }
    Some(components)
}

/// The hour of the day of an hour before noon.
pub fn before_noon(hour: f64) -> (f64, f64) {
    (if hour == 12.0 { 0.0 } else { hour }, AM)
}

/// The hour of the day of an hour after noon.
pub fn after_noon(hour: f64) -> (f64, f64) {
    (if hour == 12.0 { hour } else { hour + 12.0 }, PM)
}
