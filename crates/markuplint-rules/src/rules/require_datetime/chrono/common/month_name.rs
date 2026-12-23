//! What the parsers of a date with the name of a month have in common; chrono-node has a copy in each language.

use super::super::calculation::years::find_year_closest_to_ref;
use super::super::pattern::{Dictionary, Match, length, look_up, parse_int};
use super::super::results::{Component, ParsingComponents, ParsingResult};
use super::super::{Context, Parser};

/// The components of a date. A year that the text does not say is the one that brings the date nearest to the
/// reference.
pub fn date_components(context: &Context<'_>, year: Option<f64>, month: f64, day: f64) -> ParsingComponents {
    let components = context
        .components()
        .with(Component::Day, day)
        .with(Component::Month, month);
    with_year(context, components, year, month, day)
}

/// The components of a month, of which the first day is implied.
pub fn month_components(context: &Context<'_>, year: Option<f64>, month: f64) -> ParsingComponents {
    let mut components = context.components().with(Component::Month, month);
    components.imply(Component::Day, 1.0);
    with_year(context, components, year, month, 1.0)
}

fn with_year(
    context: &Context<'_>,
    mut components: ParsingComponents,
    year: Option<f64>,
    month: f64,
    day: f64,
) -> ParsingComponents {
    if let Some(year) = year {
        components.assign(Component::Year, year);
    } else {
        let year = find_year_closest_to_ref(&context.reference.instant, day, month);
        components.imply(Component::Year, year);
    }
    components
}

/// The month that a group of a pattern names, of the words of `months`.
pub fn month_of(months: Dictionary<f64>, name: &str) -> f64 {
    look_up(months, &name.to_lowercase()).unwrap_or(f64::NAN)
}

/// How a language reads the groups of `…MonthNameLittleEndianParser`.
#[derive(Clone, Copy)]
pub struct MonthNameReader {
    /// `MONTH_DICTIONARY`
    pub months: Dictionary<f64>,
    /// `parseOrdinalNumberPattern()`
    pub parse_day: fn(&str) -> f64,
    /// `parseYear()`
    pub parse_year: fn(&str) -> f64,
}

impl MonthNameReader {
    /// `innerExtract()` of `…MonthNameLittleEndianParser`: `5 June 2001`, or the range `5-7 June`.
    pub fn read_little_endian(self, context: &Context<'_>, found: &mut Match) -> Option<ParsingResult> {
        const DATE_GROUP: usize = 1;
        const DATE_TO_GROUP: usize = 2;
        const MONTH_NAME_GROUP: usize = 3;
        const YEAR_GROUP: usize = 4;
        let day = (self.parse_day)(found.group(DATE_GROUP));
        if day > 31.0 {
            // The number may be the end of something else (`2012-31 May`): the search goes on after it
            found.index = context.skip(found.index, length(found.group(DATE_GROUP)));
            return None;
        }
        let month = month_of(self.months, found.group(MONTH_NAME_GROUP));
        let year = found.truthy(YEAR_GROUP).map(self.parse_year);
        let mut result = context.result_of(found, date_components(context, year, month, day));
        if let Some(date_to) = found.truthy(DATE_TO_GROUP) {
            let end = result.start.clone_values();
            result.end = Some(end.with(Component::Day, (self.parse_day)(date_to)));
        }
        Some(result)
    }
}

/// `…SlashMonthFormatParser`: `9/2012`. `is_allowed` tells whether the month may be where it is in the text.
pub fn slash_month_format(is_allowed: fn(&Context<'_>, &Match) -> bool) -> Parser {
    Parser::with_word_boundary("([0-9]|0[1-9]|1[012])/([0-9]{4})", "i", move |context, found| {
        let components = month_components(context, Some(parse_int(found.group(2))), parse_int(found.group(1)));
        is_allowed(context, found).then(|| context.result_of(found, components))
    })
}
