//! What the parsers of an amount of time have in common; chrono-node has a copy in each language.

use markuplint_types::check::js_regex::JsRegex;

use super::super::calculation::duration::{Duration, Unit};
use super::super::pattern::{length, skip, trim};
use super::super::results::{Component, ParsingComponents};
use super::super::{Context, pattern::Match};

/// `parseDuration()`: the amounts that `single_time_unit` finds one after another. `read` takes a match, which has the
/// number in the first group and the unit in the second one.
///
/// chrono-node drops as many characters as the match is long from the start of the text, wherever the match is.
pub fn parse_duration(
    text: &str,
    single_time_unit: &JsRegex,
    trims: bool,
    read: impl Fn(&Match) -> Option<(Unit, f64)>,
) -> Duration {
    let mut duration = Duration::default();
    let mut remaining = text;
    while let Some(found) = Match::find(single_time_unit, remaining, 0) {
        if let Some((unit, amount)) = read(&found) {
            duration.set(unit, amount);
        }
        remaining = skip(remaining, length(found.text()));
        if trims {
            remaining = trim(remaining);
        }
    }
    duration
}

/// The present week, month or year (`this month`), of `…RelativeDateFormatParser`. Of another unit, everything is
/// implied.
pub fn present_period(context: &Context<'_>, unit: Option<Unit>) -> ParsingComponents {
    let mut components = context.components();
    let mut date = context.reference.date();
    match unit {
        Some(Unit::Week) => {
            date.add_days(-date.day());
            components.imply(Component::Month, date.month() + 1.0);
            components.imply(Component::Year, date.full_year());
        }
        Some(Unit::Month) => {
            date.set_date(1.0);
            components.assign(Component::Month, date.month() + 1.0);
            components.assign(Component::Year, date.full_year());
        }
        Some(Unit::Year) => {
            date.set_date(1.0);
            date.set_month(0.0);
            components.imply(Component::Month, date.month() + 1.0);
            components.assign(Component::Year, date.full_year());
        }
        _ => {}
    }
    components.imply(Component::Day, date.date());
    components
}
