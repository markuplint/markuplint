//! chrono-node `locales/en/refiners/`.

use super::super::super::calculation::years::find_year_closest_to_ref;
use super::super::super::common::refiners::merging_refiner;
use super::super::super::date::JsDate;
use super::super::super::pattern::{js, length, trim};
use super::super::super::results::{Component, ParsingComponents, ParsingResult, Reference};
use super::super::super::{Context, Refiner};
use super::constants::{YEAR_PATTERN, parse_duration, parse_year};

/// `modifierOffset()`
fn modifier_offset(modifier: &str) -> f64 {
    match modifier {
        "next" => 1.0,
        "last" | "past" => -1.0,
        _ => 0.0,
    }
}

/// `ENEndOfPeriodRefiner`: `end of` before a month or a relative period.
pub fn end_of_period(context: &Context<'_>, mut results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    for result in &mut results {
        let prefix = js!(r"\b(?:last\s+day|end)\s+of\s+(?:the\s+)?$", "i").captures(context.text_before(result.index));
        let Some(prefix) = prefix.and_then(|prefix| prefix.numbered.into_iter().next().flatten()) else {
            continue;
        };
        let period = js!(r"^(this|last|past|next)\s*(week|month|year)$", "i").captures(&result.text);
        if let Some(period) = period {
            let group = |index: usize| period.numbered[index].as_deref().unwrap_or_default().to_lowercase();
            move_to_end_of_relative_period(context, result, &group(1), &group(2));
        } else if result.start.is_certain(Component::Month) && !result.start.is_certain(Component::Day) {
            move_to_end_of_month(context, result);
        } else {
            continue;
        }
        result.start.imply(Component::Hour, 12.0);
        result.start.imply(Component::Minute, 0.0);
        result.start.imply(Component::Second, 0.0);
        result.start.imply(Component::Millisecond, 0.0);
        if !result.start.is_certain(Component::TimezoneOffset) {
            result.start.delete(Component::TimezoneOffset);
        }
        result.index -= prefix.len();
        result.text.insert_str(0, &prefix);
    }
    results
}

/// `moveToEndOfRelativePeriod()`
fn move_to_end_of_relative_period(context: &Context<'_>, result: &mut ParsingResult, modifier: &str, period: &str) {
    let offset = modifier_offset(modifier);
    let reference = context.reference.date();
    let last_day = match period {
        "week" => {
            let mut last_day = reference.clone();
            last_day.add_days(6.0 - reference.day() + offset * 7.0);
            last_day
        }
        "month" => JsDate::local_day(
            reference.full_year(),
            reference.month() + offset + 1.0,
            0.0,
            reference.zone(),
        ),
        _ => JsDate::local_day(reference.full_year() + offset, 11.0, 31.0, reference.zone()),
    };
    result.start.assign(Component::Day, last_day.date());
    result.start.assign(Component::Month, last_day.month() + 1.0);
    result.start.assign(Component::Year, last_day.full_year());
    result.start.delete(Component::Weekday);
    result.start.imply(Component::Weekday, last_day.day());
}

/// `moveToEndOfMonth()`
fn move_to_end_of_month(context: &Context<'_>, result: &mut ParsingResult) {
    let reference = context.reference.date();
    let last_day_of = |year, month| JsDate::local_day(year, month, 0.0, reference.zone()).date();
    let month = result.start.number(Component::Month);
    let mut year = result.start.number(Component::Year);
    let suffix = js!(r"^\s+(this|last|past|next)\s+year(?=\W|$)", "i").captures(context.text_from(result.text_end()));
    if let Some(suffix) = suffix {
        let group = |index: usize| suffix.numbered[index].as_deref().unwrap_or_default();
        year = reference.full_year() + modifier_offset(&group(1).to_lowercase());
        result.start.assign(Component::Year, year);
        result.text.push_str(group(0));
    }
    if !result.start.is_certain(Component::Year) {
        year = find_year_closest_to_ref(&reference, last_day_of(year, month), month);
        result.start.imply(Component::Year, year);
    }
    result.start.assign(Component::Day, last_day_of(year, month));
}

/// `ENExtractYearSuffixRefiner`: a year after a date without one.
pub fn extract_year_suffix(context: &Context<'_>, mut results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    for result in &mut results {
        if !result.start.is_date_with_unknown_year() {
            continue;
        }
        let pattern = js!(&format!(r"^\s*({YEAR_PATTERN})"), "i");
        let Some(found) = pattern.captures(context.text_from(result.text_end())) else {
            continue;
        };
        let group = |index: usize| found.numbered[index].as_deref().unwrap_or_default();
        if length(trim(group(0))) <= 3 {
            continue;
        }
        let year = parse_year(group(1));
        if let Some(end) = &mut result.end {
            end.assign(Component::Year, year);
        }
        result.start.assign(Component::Year, year);
        result.text.push_str(group(0));
    }
    results
}

/// The result of an amount of time from the date of another result.
fn relative_to(date: &ParsingResult, amount: &str, is_before: bool, index: usize, text: String) -> ParsingResult {
    let duration = parse_duration(amount).unwrap_or_default();
    let duration = if is_before { duration.reverse() } else { duration };
    let reference = Reference {
        instant: date.start.date(),
    };
    ParsingResult {
        index,
        text,
        start: ParsingComponents::relative(&reference, duration),
        end: None,
    }
}

/// `ENMergeRelativeAfterDateRefiner`: `2020-02-13 +2 weeks`
pub fn merge_relative_after_date() -> Refiner {
    merging_refiner(
        |between, _, next| trim(between).is_empty() && next.text.starts_with(['+', '-']),
        |between, current, next| {
            let text = format!("{}{between}{}", current.text, next.text);
            relative_to(&current, &next.text, next.text.starts_with('-'), current.index, text)
        },
    )
}

/// `ENMergeRelativeFollowByDateRefiner`: `2 weeks before 2020-02-13`
pub fn merge_relative_follow_by_date() -> Refiner {
    fn is_before(result: &ParsingResult) -> bool {
        js!(r"\s+(before|from)$", "i").is_match(&result.text)
    }
    fn is_after(result: &ParsingResult) -> bool {
        js!(r"\s+(after|since)$", "i").is_match(&result.text)
    }
    merging_refiner(
        |between, current, next| {
            // JS takes a component that is 0 or `NaN` for one that is missing
            let has = |component| {
                let value = next.start.number(component);
                value != 0.0 && !value.is_nan()
            };
            trim(between).is_empty()
                && (is_before(current) || is_after(current))
                && has(Component::Day)
                && has(Component::Month)
                && has(Component::Year)
        },
        |between, current, next| {
            let text = format!("{}{between}{}", current.text, next.text);
            relative_to(&next, &current.text, is_before(&current), current.index, text)
        },
    )
}

/// `ENUnlikelyFormatFilter`: drops `may` and `the second` among other words.
pub fn filter_unlikely_formats(context: &Context<'_>, mut results: Vec<ParsingResult>) -> Vec<ParsingResult> {
    results.retain(|result| {
        let text = trim(&result.text);
        if text == trim(context.text) {
            return true;
        }
        let text = text.to_lowercase();
        if text == "may" && !js!(r"\b(in)$", "i").is_match(trim(context.text_before(result.index))) {
            return false;
        }
        !text.ends_with("the second")
    });
    results
}
