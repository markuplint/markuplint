//! chrono-node `calculation/mergingCalculation.js`.

use super::super::results::{Component, PM, ParsingComponents, ParsingResult};
use super::{assign_similar_date, imply_similar_date};

/// `mergeDateTimeResult()`: a date and a time as one result.
pub fn merge_date_time_result(date: &ParsingResult, time: &ParsingResult) -> ParsingResult {
    let mut result = date.clone_values();
    result.start = merge_date_time_component(&date.start, &time.start);
    if date.end.is_some() || time.end.is_some() {
        let mut end = merge_date_time_component(
            date.end.as_ref().unwrap_or(&date.start),
            time.end.as_ref().unwrap_or(&time.start),
        );
        let end_date = end.date();
        if date.end.is_none() && end_date.time() < result.start.date().time() {
            let mut next_day = end_date;
            next_day.add_days(1.0);
            if end.is_certain(Component::Day) {
                assign_similar_date(&mut end, &next_day);
            } else {
                imply_similar_date(&mut end, &next_day);
            }
        }
        result.end = Some(end);
    }
    result
}

/// `mergeDateTimeComponent()`
fn merge_date_time_component(date: &ParsingComponents, time: &ParsingComponents) -> ParsingComponents {
    use Component::{Hour, Meridiem, Millisecond, Minute, Second, TimezoneOffset};

    let mut merged = date.clone_values();
    if time.is_certain(Hour) {
        merged.assign(Hour, time.number(Hour));
        merged.assign(Minute, time.number(Minute));
        if time.is_certain(Second) {
            merged.assign(Second, time.number(Second));
            if time.is_certain(Millisecond) {
                merged.assign(Millisecond, time.number(Millisecond));
            } else {
                merged.imply(Millisecond, time.number(Millisecond));
            }
        } else {
            merged.imply(Second, time.number(Second));
            merged.imply(Millisecond, time.number(Millisecond));
        }
    } else {
        merged.imply(Hour, time.number(Hour));
        merged.imply(Minute, time.number(Minute));
        merged.imply(Second, time.number(Second));
        merged.imply(Millisecond, time.number(Millisecond));
    }
    if time.is_certain(TimezoneOffset) {
        merged.assign(TimezoneOffset, time.number(TimezoneOffset));
    }
    let date_has_meaningful_meridiem =
        date.get(Meridiem).is_some() && (date.is_certain(Meridiem) || date.is_casual_reference());
    if let Some(meridiem) = time.get(Meridiem) {
        if time.is_certain(Meridiem) {
            merged.assign(Meridiem, meridiem);
        } else if !date_has_meaningful_meridiem {
            merged.imply(Meridiem, meridiem);
        }
    }
    if merged.get(Meridiem) == Some(PM) && merged.number(Hour) < 12.0 {
        let hour = merged.number(Hour) + 12.0;
        if time.is_certain(Hour) {
            merged.assign(Hour, hour);
        } else {
            merged.imply(Hour, hour);
        }
    }
    merged.add_tags_of(date);
    merged.add_tags_of(time);
    merged
}
