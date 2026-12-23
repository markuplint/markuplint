//! chrono-node `common/` and `configurations.js`: what the languages share.

pub mod casual_references;
pub mod iso_format;
pub mod month_name;
pub mod refiners;
pub mod slash_date_format;
pub mod specific_time;
pub mod time_expression;
pub mod time_units;

use super::{Chrono, Parser, Refiner};

/// The place of `ExtractTimezoneOffsetRefiner` among the refiners, for the language that takes it out.
pub const TIMEZONE_OFFSET_REFINER: usize = 1;
/// The place of `MergeWeekdayComponentRefiner` among the refiners, for the language that takes it out.
pub const WEEKDAY_REFINER: usize = 2;

/// `includeCommonConfiguration()`: the parsers and the refiners of a language between those of every language.
pub fn include_common_configuration(mut parsers: Vec<Parser>, refiners: Vec<Refiner>) -> Chrono {
    parsers.insert(0, iso_format::parser());
    let mut all: Vec<Refiner> = vec![
        Box::new(refiners::remove_overlaps),
        Box::new(refiners::extract_timezone_offset),
        Box::new(refiners::merge_weekday_component),
    ];
    all.extend(refiners);
    all.extend(common_last_refiners());
    Chrono { parsers, refiners: all }
}

/// The refiners that every language has at the end. `ForwardDateRefiner` does nothing without the option
/// `forwardDate`.
fn common_last_refiners() -> [Refiner; 3] {
    [
        Box::new(refiners::extract_timezone_abbreviation),
        Box::new(refiners::remove_overlaps),
        Box::new(refiners::filter_unlikely_formats),
    ]
}
