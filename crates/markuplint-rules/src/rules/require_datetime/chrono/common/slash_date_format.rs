//! chrono-node `common/parsers/SlashDateFormatParser.js`.

use super::super::Parser;
use super::super::calculation::years::find_most_likely_ad_year;
use super::super::pattern::{js, parse_int, regex};
use super::month_name::date_components;

const PATTERN: &str =
    r"([^\d]|^)([0-3]{0,1}[0-9]{1})[\/\.\-]([0-3]{0,1}[0-9]{1})(?:[\/\.\-]([0-9]{4}|[0-9]{2}))?(\W|$)";

const OPENING_GROUP: usize = 1;
const FIRST_NUMBERS_GROUP: usize = 2;
const SECOND_NUMBERS_GROUP: usize = 3;
const YEAR_GROUP: usize = 4;
const ENDING_GROUP: usize = 5;

/// A date in digits; with `little_endian`, the day comes before the month.
pub fn parser(little_endian: bool) -> Parser {
    let (month_group, day_group) = if little_endian {
        (SECOND_NUMBERS_GROUP, FIRST_NUMBERS_GROUP)
    } else {
        (FIRST_NUMBERS_GROUP, SECOND_NUMBERS_GROUP)
    };
    Parser::new(regex(PATTERN, "i"), move |context, found| {
        let index = found.end_of(OPENING_GROUP);
        let index_end = found.start_of(ENDING_GROUP);
        if js!(r"\d/?$").is_match(context.text_before(index)) || js!(r"^/?\d").is_match(context.text_from(index_end)) {
            return None;
        }
        let text = context.substring(index, index_end);
        if js!(r"^\d\.\d$").is_match(text) || js!(r"^\d\.\d{1,2}\.\d{1,2}\s*$").is_match(text) {
            return None;
        }
        // A date without a year is written with a slash
        if found.truthy(YEAR_GROUP).is_none() && !text.contains('/') {
            return None;
        }
        let mut month = parse_int(found.group(month_group));
        let mut day = parse_int(found.group(day_group));
        if month > 12.0 {
            if !((1.0..=12.0).contains(&day) && month <= 31.0) {
                return None;
            }
            (day, month) = (month, day);
        }
        if !(1.0..=31.0).contains(&day) {
            return None;
        }
        let year = found
            .truthy(YEAR_GROUP)
            .map(|year| find_most_likely_ad_year(parse_int(year)));
        Some(context.result(index, text, date_components(context, year, month, day)))
    })
}
