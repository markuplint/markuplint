//! chrono-node `locales/en/`: English, with the month before the day in a date in digits.

mod constants;
mod parsers;
mod refiners;

use super::super::common::refiners::{merge_date_range, merge_date_time, remove_overlaps};
use super::super::common::{include_common_configuration, slash_date_format};
use super::super::pattern::js;
use super::super::{Chrono, Refiner};

/// `ENDefaultConfiguration.createCasualConfiguration()`
pub fn casual() -> Chrono {
    let mut chrono = include_common_configuration(
        vec![
            slash_date_format::parser(false),
            parsers::time_unit_within_format(),
            parsers::month_name_little_endian(),
            parsers::month_name_middle_endian(),
            parsers::weekday(),
            parsers::slash_month_format(),
            parsers::time_expression(),
            parsers::time_unit_ago_format(),
            parsers::time_unit_later_format(),
            parsers::year_month_name(),
        ],
        vec![merge_en_date_time()],
    );
    chrono.parsers.insert(0, parsers::year_month_day());
    chrono.parsers.extend([
        parsers::casual_date(),
        parsers::casual_time(),
        parsers::end_of_current_month(),
        parsers::month_name(),
        parsers::relative_date_format(),
        parsers::time_unit_casual_relative_format(),
    ]);
    let first: [Refiner; 4] = [
        Box::new(refiners::end_of_period),
        Box::new(remove_overlaps),
        refiners::merge_relative_after_date(),
        refiners::merge_relative_follow_by_date(),
    ];
    chrono.refiners.splice(0..0, first);
    let last: [Refiner; 4] = [
        merge_en_date_time(),
        Box::new(refiners::extract_year_suffix),
        merge_date_range(|between| js!(r"^\s*(to|-|–|until|through|till)\s*$", "i").is_match(between)),
        Box::new(refiners::filter_unlikely_formats),
    ];
    chrono.refiners.extend(last);
    chrono
}

/// `ENMergeDateTimeRefiner`
fn merge_en_date_time() -> Refiner {
    merge_date_time(|between| js!(r"^\s*(T|at|after|before|on|of|,|-|\.|∙|:)?\s*$").is_match(between))
}
