//! chrono-node `common/parsers/ISOFormatParser.js`.

use super::super::Parser;
use super::super::pattern::parse_int;
use super::super::results::Component;

const PATTERN: &str = r"([0-9]{4})\-([0-9]{1,2})\-([0-9]{1,2})(?:T([0-9]{1,2}):([0-9]{1,2})(?::([0-9]{1,2})(?:\.(\d{1,4}))?)?(Z|([+-]\d{2}):?(\d{2})?)?)?(?=\W|$)";

const YEAR_NUMBER_GROUP: usize = 1;
const MONTH_NUMBER_GROUP: usize = 2;
const DATE_NUMBER_GROUP: usize = 3;
const HOUR_NUMBER_GROUP: usize = 4;
const MINUTE_NUMBER_GROUP: usize = 5;
const SECOND_NUMBER_GROUP: usize = 6;
const MILLISECOND_NUMBER_GROUP: usize = 7;
const TZD_GROUP: usize = 8;
const TZD_HOUR_OFFSET_GROUP: usize = 9;
const TZD_MINUTE_OFFSET_GROUP: usize = 10;

pub fn parser() -> Parser {
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let mut components = context
            .components()
            .with(Component::Year, parse_int(found.group(YEAR_NUMBER_GROUP)))
            .with(Component::Month, parse_int(found.group(MONTH_NUMBER_GROUP)))
            .with(Component::Day, parse_int(found.group(DATE_NUMBER_GROUP)));
        if let Some(hour) = found.get(HOUR_NUMBER_GROUP) {
            components.assign(Component::Hour, parse_int(hour));
            components.assign(Component::Minute, parse_int(found.group(MINUTE_NUMBER_GROUP)));
            if let Some(second) = found.get(SECOND_NUMBER_GROUP) {
                components.assign(Component::Second, parse_int(second));
            }
            if let Some(millisecond) = found.get(MILLISECOND_NUMBER_GROUP) {
                components.assign(Component::Millisecond, parse_int(millisecond));
            }
            if found.get(TZD_GROUP).is_some() {
                let offset = found.get(TZD_HOUR_OFFSET_GROUP).map_or(0.0, |hour| {
                    let hours = parse_int(hour) * 60.0;
                    let minutes = found.get(TZD_MINUTE_OFFSET_GROUP).map_or(0.0, parse_int);
                    if hours < 0.0 { hours - minutes } else { hours + minutes }
                });
                components.assign(Component::TimezoneOffset, offset);
            }
        }
        Some(context.result_of(found, components))
    })
}
