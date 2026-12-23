//! chrono-node `common/refiners/` and `common/abstractRefiners.js`.

use super::super::calculation::duration::{Duration, Unit, add_duration};
use super::super::calculation::imply_similar_date;
use super::super::calculation::merging::merge_date_time_result;
use super::super::pattern::{js, length, parse_int, trim};
use super::super::results::{Component, ParsingComponents, ParsingResult};
use super::super::timezone::to_timezone_offset;
use super::super::{Context, Refiner};

/// `MergingRefiner`: takes a result and the next one, and puts one result in their place when `should_merge` says so
/// of them and the text between them.
pub fn merging_refiner(
    should_merge: impl Fn(&str, &ParsingResult, &ParsingResult) -> bool + Send + Sync + 'static,
    merge: impl Fn(&str, ParsingResult, ParsingResult) -> ParsingResult + Send + Sync + 'static,
) -> Refiner {
    Box::new(move |context, results| merge_results(context, results, &should_merge, &merge))
}

fn merge_results(
    context: &Context<'_>,
    results: Vec<ParsingResult>,
    should_merge: impl Fn(&str, &ParsingResult, &ParsingResult) -> bool,
    merge: impl Fn(&str, ParsingResult, ParsingResult) -> ParsingResult,
) -> Vec<ParsingResult> {
    let mut merged = Vec::with_capacity(results.len());
    let mut results = results.into_iter();
    let Some(mut current) = results.next() else {
        return merged;
    };
    for next in results {
        let between = context.substring(current.text_end(), next.index);
        if should_merge(between, &current, &next) {
            current = merge(between, current, next);
        } else {
            merged.push(std::mem::replace(&mut current, next));
        }
    }
    merged.push(current);
    merged
}

/// `OverlapRemovalRefiner`: of two results that overlap, the longer one stays, or the first.
pub fn remove_overlaps(_: &Context<'_>, results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    let mut filtered = Vec::with_capacity(results.len());
    let mut results = results.into_iter();
    let Some(mut previous) = results.next() else {
        return filtered;
    };
    for result in results {
        if result.index >= previous.text_end() {
            filtered.push(std::mem::replace(&mut previous, result));
        } else if length(&result.text) > length(&previous.text) {
            previous = result;
        }
    }
    filtered.push(previous);
    filtered
}

/// `ExtractTimezoneOffsetRefiner`: `+09:00` and `GMT-5` after a result.
pub fn extract_timezone_offset(context: &Context<'_>, mut results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    for result in &mut results {
        if result.start.is_certain(Component::TimezoneOffset) {
            continue;
        }
        let pattern = js!(r"^\s*(?:\(?(?:GMT|UTC)\s?)?([+-])(\d{1,2})(?::?(\d{2}))?\)?", "i");
        let Some(found) = pattern.captures(context.text_from(result.text_end())) else {
            continue;
        };
        let group = |index: usize| found.numbered[index].as_deref();
        let hours = group(2).map_or(0.0, parse_int);
        let minutes = group(3).map_or(0.0, parse_int);
        let mut offset = hours * 60.0 + minutes;
        if offset > 14.0 * 60.0 {
            continue;
        }
        if group(1) == Some("-") {
            offset = -offset;
        }
        if let Some(end) = &mut result.end {
            end.assign(Component::TimezoneOffset, offset);
        }
        result.start.assign(Component::TimezoneOffset, offset);
        result.text.push_str(group(0).unwrap_or_default());
    }
    results
}

/// `ExtractTimezoneAbbrRefiner`: `JST` and `(PST)` after a result.
pub fn extract_timezone_abbreviation(context: &Context<'_>, mut results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    for result in &mut results {
        let pattern = js!(r"^\s*,?\s*\(?([A-Z]{2,4})\)?(?=\W|$)", "i");
        let Some(found) = pattern.captures(context.text_from(result.text_end())) else {
            continue;
        };
        let group = |index: usize| found.numbered[index].as_deref().unwrap_or_default();
        let abbreviation = group(1).to_ascii_uppercase();
        let is_upper_case = abbreviation == group(1);
        let Some(offset) = to_timezone_offset(&abbreviation, &result.start.date()) else {
            continue;
        };
        let start = &mut result.start;
        let is_certain = start.is_certain(Component::TimezoneOffset);
        let differs = start
            .get(Component::TimezoneOffset)
            .is_some_and(|current| current != offset);
        if differs && (is_certain || !is_upper_case) {
            continue;
        }
        if start.is_only_date() && !is_upper_case {
            continue;
        }
        result.text.push_str(group(0));
        if !is_certain {
            start.assign(Component::TimezoneOffset, offset);
        }
        if let Some(end) = &mut result.end
            && !end.is_certain(Component::TimezoneOffset)
        {
            end.assign(Component::TimezoneOffset, offset);
        }
    }
    results
}

/// `UnlikelyFormatFilter`: drops a result that is only a number, and a date that does not exist.
pub fn filter_unlikely_formats(_: &Context<'_>, mut results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    results.retain(|result| {
        !js!(r"^\d*(\.\d*)?$").is_match(&result.text.replacen(' ', "", 1))
            && result.start.is_valid_date()
            && result.end.as_ref().is_none_or(ParsingComponents::is_valid_date)
    });
    results
}

/// `MergeWeekdayComponentRefiner`: a weekday before the date that it belongs to (`Sunday 5 Jan`).
pub fn merge_weekday_component(context: &Context<'_>, results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    merge_results(
        context,
        results,
        |between, current, next| {
            current.start.is_only_weekday()
                && !current.start.is_certain(Component::Hour)
                && next.start.is_certain(Component::Day)
                && !next.start.is_relative_date()
                && js!(r"^,?\s*$").is_match(between)
        },
        |between, current, next| {
            let mut merged = next.clone_values();
            merged.index = current.index;
            merged.text = format!("{}{between}{}", current.text, next.text);
            assign_weekday(&mut merged, &current);
            merged
        },
    )
}

/// Writes the weekday of another result into `result`.
pub fn assign_weekday(result: &mut ParsingResult, other: &ParsingResult) {
    let weekday = other.start.number(Component::Weekday);
    result.start.assign(Component::Weekday, weekday);
    if let Some(end) = &mut result.end {
        end.assign(Component::Weekday, weekday);
    }
}

/// `AbstractMergeDateTimeRefiner`: a date and a time, in either order, with text between them that `is_between` takes.
pub fn merge_date_time(is_between: fn(&str) -> bool) -> Refiner {
    merging_refiner(
        move |between, current, next| {
            let is_date_then_time = current.start.is_only_date() && next.start.is_only_time();
            let is_time_then_date = current.start.is_only_time() && next.start.is_only_date();
            if is_time_then_date && trim(between) == ":" {
                return false;
            }
            (is_date_then_time || is_time_then_date) && is_between(between)
        },
        |between, current, next| {
            let mut merged = if current.start.is_only_date() {
                merge_date_time_result(&current, &next)
            } else {
                merge_date_time_result(&next, &current)
            };
            merged.index = current.index;
            merged.text = format!("{}{between}{}", current.text, next.text);
            merged
        },
    )
}

/// `AbstractMergeDateRangeRefiner`: two dates with text between them that `is_between` takes. A component that only
/// one of the dates has is implied in the other one, and dates in the wrong order are put in order.
pub fn merge_date_range(is_between: fn(&str) -> bool) -> Refiner {
    merging_refiner(
        move |between, current, next| current.end.is_none() && next.end.is_none() && is_between(between),
        merge_range,
    )
}

fn merge_range(between: &str, mut from: ParsingResult, mut to: ParsingResult) -> ParsingResult {
    let index = from.index.min(to.index);
    let text = if from.index < to.index {
        format!("{}{between}{}", from.text, to.text)
    } else {
        format!("{}{between}{}", to.text, from.text)
    };
    if !from.start.is_only_weekday() && !to.start.is_only_weekday() {
        imply_known_components(&mut from, &to);
        imply_known_components(&mut to, &from);
    }
    if from.start.date().time() > to.start.date().time() {
        let from_date = from.start.date();
        let to_date = to.start.date();
        let after = |date, unit, amount| add_duration(date, &mut Duration::of(unit, amount));
        if to.start.is_only_weekday() && after(&to_date, Unit::Day, 7.0).time() > from_date.time() {
            imply_similar_date(&mut to.start, &after(&to_date, Unit::Day, 7.0));
        } else if from.start.is_only_weekday() && after(&from_date, Unit::Day, -7.0).time() < to_date.time() {
            imply_similar_date(&mut from.start, &after(&from_date, Unit::Day, -7.0));
        } else if to.start.is_date_with_unknown_year() && after(&to_date, Unit::Year, 1.0).time() > from_date.time() {
            to.start
                .imply(Component::Year, after(&to_date, Unit::Year, 1.0).full_year());
        } else if from.start.is_date_with_unknown_year() && after(&from_date, Unit::Year, -1.0).time() < to_date.time()
        {
            from.start
                .imply(Component::Year, after(&from_date, Unit::Year, -1.0).full_year());
        } else {
            std::mem::swap(&mut from, &mut to);
        }
    }
    ParsingResult {
        index,
        text,
        start: from.start,
        end: Some(to.start),
    }
}

/// Implies in `target` what `source` knows and `target` does not.
fn imply_known_components(target: &mut ParsingResult, source: &ParsingResult) {
    for component in Component::ALL {
        if source.start.is_certain(component) {
            target.start.imply(component, source.start.number(component));
        }
    }
}
