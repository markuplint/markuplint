//! chrono-node `locales/en/parsers/`.

use super::super::super::Parser;
use super::super::super::calculation::assign_similar_date;
use super::super::super::calculation::duration::Duration;
use super::super::super::calculation::weekdays::{FRIDAY, MONDAY, Modifier, SATURDAY, SUNDAY};
use super::super::super::common::casual_references as references;
use super::super::super::common::month_name::{self, MonthNameReader, date_components, month_components, month_of};
use super::super::super::common::time_expression::{TimeExpression, extract_primary_time_components, read_part_of_day};
use super::super::super::common::time_units::present_period;
use super::super::super::date::JsDate;
use super::super::super::pattern::{js, length, look_up, match_any_pattern, parse_int};
use super::super::super::results::Component;
use super::constants::{
    FULL_MONTH_NAME_DICTIONARY, MONTH_DICTIONARY, TIME_UNIT_DICTIONARY, WEEKDAY_DICTIONARY, YEAR_PATTERN,
    ordinal_number_pattern, parse_duration, parse_ordinal_number_pattern, parse_year, time_units_pattern,
};

/// `ENCasualDateParser`
pub fn casual_date() -> Parser {
    const PATTERN: &str = r"(now|today|tonight|tomorrow|overmorrow|tmr|tmrw|yesterday|last\s*night)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let reference = &context.reference;
        let components = match found.text().to_lowercase().as_str() {
            "now" => references::now(reference),
            "today" => references::today(reference),
            "yesterday" => references::yesterday(reference),
            "tomorrow" | "tmr" | "tmrw" => references::tomorrow(reference),
            "tonight" => references::tonight(reference, 22.0),
            "overmorrow" => references::the_day_after(reference, 2.0),
            // last night
            _ => {
                let mut target = reference.date();
                if target.hours() > 6.0 {
                    target.add_days(-1.0);
                }
                let mut components = context.components();
                assign_similar_date(&mut components, &target);
                components.imply(Component::Hour, 0.0);
                components
            }
        };
        Some(context.result_of(found, components))
    })
}

/// `ENCasualTimeParser`
pub fn casual_time() -> Parser {
    const PATTERN: &str = r"(?:this)?\s{0,3}(morning|afternoon|evening|night|midnight|midday|noon)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let reference = &context.reference;
        let components = match found.group(1).to_lowercase().as_str() {
            "afternoon" => references::afternoon(reference, 15.0),
            "evening" | "night" => references::evening(reference, 20.0),
            "midnight" => references::midnight(reference),
            "morning" => references::morning(reference, 6.0),
            _ => references::noon(reference),
        };
        Some(context.result_of(found, components))
    })
}

/// `ENEndOfCurrentMonthParser`
pub fn end_of_current_month() -> Parser {
    const PATTERN: &str = r"(?:last\s+day|end)\s+of\s+(?:the\s+)?month(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let target = context.reference.date();
        let month = target.month() + 1.0;
        let last_day = JsDate::local_day(target.full_year(), month, 0.0, target.zone()).date();
        let components = context
            .components()
            .with(Component::Day, last_day)
            .with(Component::Month, month)
            .with(Component::Year, target.full_year());
        Some(context.result_of(found, components))
    })
}

/// `ENMonthNameLittleEndianParser`
pub fn month_name_little_endian() -> Parser {
    const READER: MonthNameReader = MonthNameReader {
        months: MONTH_DICTIONARY,
        parse_day: parse_ordinal_number_pattern,
        parse_year,
    };
    let ordinal = ordinal_number_pattern();
    let month = match_any_pattern(MONTH_DICTIONARY);
    let pattern = format!(
        r"(?:on\s{{0,3}})?({ordinal})(?:\s{{0,3}}(?:to|\-|\–|until|through|till)\s{{0,3}}({ordinal}))?(?:-|/|\s{{0,3}}(?:of)?\s{{0,3}})({month})(?:(?:-|/|,?\s{{0,3}})({YEAR_PATTERN}(?!\w)))?(?=\W|$)"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        READER.read_little_endian(context, found)
    })
}

/// `ENMonthNameMiddleEndianParser`
pub fn month_name_middle_endian() -> Parser {
    const MONTH_NAME_GROUP: usize = 1;
    const DATE_GROUP: usize = 2;
    const DATE_TO_GROUP: usize = 3;
    const YEAR_GROUP: usize = 4;
    let ordinal = ordinal_number_pattern();
    let month = match_any_pattern(MONTH_DICTIONARY);
    let pattern = format!(
        r"({month})(?:-|/|\s*,?\s*)({ordinal})(?!\s*(?:am|pm))\s*(?:(?:to|\-)\s*({ordinal})\s*)?(?:(?:-|/|\s*,\s*|\s+)({YEAR_PATTERN}))?(?=\W|$)(?!\:\d)"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let day = parse_ordinal_number_pattern(found.group(DATE_GROUP));
        if day > 31.0 {
            return None;
        }
        let month = month_of(MONTH_DICTIONARY, found.group(MONTH_NAME_GROUP));
        let year = found.truthy(YEAR_GROUP).map(parse_year);
        let mut result = context.result_of(found, date_components(context, year, month, day));
        if let Some(date_to) = found.truthy(DATE_TO_GROUP) {
            let end = result.start.clone_values();
            result.end = Some(end.with(Component::Day, parse_ordinal_number_pattern(date_to)));
        }
        Some(result)
    })
}

/// `ENMonthNameParser`
pub fn month_name() -> Parser {
    const PREFIX_GROUP: usize = 1;
    const MONTH_NAME_GROUP: usize = 2;
    const YEAR_GROUP: usize = 3;
    let pattern = format!(
        r"((?:in)\s*)?({})\s*(?:(?:,|-|of)?\s*({YEAR_PATTERN})?)?(?=[^\s\w]|\s+[^0-9]|\s+$|$)",
        match_any_pattern(MONTH_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let name = found.group(MONTH_NAME_GROUP).to_lowercase();
        // An abbreviation alone (`Mar`) is not taken for a month
        if length(found.text()) <= 3 && look_up(FULL_MONTH_NAME_DICTIONARY, &name).is_none() {
            return None;
        }
        let month = month_of(MONTH_DICTIONARY, &name);
        let components = month_components(context, found.truthy(YEAR_GROUP).map(parse_year), month);
        let prefix = found.group(PREFIX_GROUP).len();
        Some(context.result(found.index + prefix, &found.text()[prefix..], components))
    })
}

/// `ENRelativeDateFormatParser`
pub fn relative_date_format() -> Parser {
    const MODIFIER_WORD_GROUP: usize = 1;
    const RELATIVE_WORD_GROUP: usize = 2;
    let pattern = format!(
        r"(this|last|past|next|after\s*this)\s*({})(?=\s*)(?=\W|$)",
        match_any_pattern(TIME_UNIT_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let modifier = found.group(MODIFIER_WORD_GROUP).to_lowercase();
        let unit_word = found.group(RELATIVE_WORD_GROUP).to_lowercase();
        let unit = look_up(TIME_UNIT_DICTIONARY, &unit_word)?;
        Some(match modifier.as_str() {
            "last" | "past" => context.relative_result(found, Duration::of(unit, -1.0)),
            "this" => {
                // The abbreviations of the units are not read here
                let is_word = ["week", "month", "year"].iter().any(|word| unit_word.contains(word));
                context.result_of(found, present_period(context, is_word.then_some(unit)))
            }
            // next, after this
            _ => context.relative_result(found, Duration::of(unit, 1.0)),
        })
    })
}

/// `ENSlashMonthFormatParser`, which does not read the end of a longer date.
pub fn slash_month_format() -> Parser {
    month_name::slash_month_format(|context, found| !js!(r"\d\/?$").is_match(context.text_before(found.index)))
}

/// `ENTimeExpressionParser`
pub fn time_expression() -> Parser {
    TimeExpression {
        following_phase: r"\s*(?:\-|\–|\~|\〜|to|until|through|till|\?)\s*",
        primary_prefix: r"(?:(?:at|from)\s*)??",
        primary_suffix: r"(?:\s*(?:o\W*clock|at\s*night|in\s*the\s*(?:morning|afternoon)))?(?!/)(?=\W|$)",
        extract_primary: |context, found| {
            let mut components = extract_primary_time_components(context, found)?;
            read_part_of_day(&mut components, found.text(), ["night", "afternoon", "morning"]);
            Some(components)
        },
        ..TimeExpression::BASE
    }
    .parser()
}

/// `ENTimeUnitAgoFormatParser`
pub fn time_unit_ago_format() -> Parser {
    let pattern = format!(r"({})\s{{0,5}}(?:ago|before|earlier)(?=\W|$)", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let duration = parse_duration(found.group(1))?;
        Some(context.relative_result(found, duration.reverse()))
    })
}

/// `ENTimeUnitCasualRelativeFormatParser`
pub fn time_unit_casual_relative_format() -> Parser {
    let pattern = format!(r"(this|last|past|next|after|\+|-)\s*({})(?=\W|$)", time_units_pattern());
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let duration = parse_duration(found.group(2))?;
        let duration = match found.group(1).to_lowercase().as_str() {
            "last" | "past" | "-" => duration.reverse(),
            _ => duration,
        };
        Some(context.relative_result(found, duration))
    })
}

/// `ENTimeUnitLaterFormatParser`
pub fn time_unit_later_format() -> Parser {
    let pattern = format!(
        r"({})\s{{0,5}}(?:later|after|from now|henceforth|forward|out)(?=(?:\W|$))",
        time_units_pattern()
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let duration = parse_duration(found.group(1))?;
        Some(context.relative_result(found, duration))
    })
}

/// `ENTimeUnitWithinFormatParser`, which needs the prefix without the option `forwardDate`.
pub fn time_unit_within_format() -> Parser {
    let pattern = format!(
        r"(?:within|in|for)\s*(?:(?:about|around|roughly|approximately|just)\s*(?:~\s*)?)?({})(?=\W|$)",
        time_units_pattern()
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        if js!(r"^for\s*the\s*\w+", "i").is_match(found.text()) {
            return None;
        }
        let duration = parse_duration(found.group(1))?;
        Some(context.relative_result(found, duration))
    })
}

/// `ENWeekdayParser`
pub fn weekday() -> Parser {
    const PREFIX_GROUP: usize = 1;
    const WEEKDAY_GROUP: usize = 2;
    const POSTFIX_GROUP: usize = 3;
    let pattern = format!(
        r"(?:(?:\,|\(|\（)\s*)?(?:on\s*?)?(?:(this|last|past|next)\s*)?({}|weekend|weekday)(?:\s*(?:\,|\)|\）))?(?:\s*(?:of\s*)?(this|last|past|next)\s*week)?(?=\W|$)",
        match_any_pattern(WEEKDAY_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let modifier_word = found.truthy(PREFIX_GROUP).or_else(|| found.truthy(POSTFIX_GROUP));
        let modifier = match modifier_word.unwrap_or_default().to_lowercase().as_str() {
            "last" | "past" => Some(Modifier::Last),
            "next" => Some(Modifier::Next),
            "this" => Some(Modifier::This),
            _ => None,
        };
        let is_last = modifier == Some(Modifier::Last);
        let word = found.group(WEEKDAY_GROUP).to_lowercase();
        let weekday = if let Some(weekday) = look_up(WEEKDAY_DICTIONARY, &word) {
            weekday
        } else if word == "weekend" {
            if is_last { SUNDAY } else { SATURDAY }
        } else {
            // weekday
            let today = context.reference.date().day();
            if today == SUNDAY || today == SATURDAY {
                if is_last { FRIDAY } else { MONDAY }
            } else {
                let weekday = today - 1.0;
                (if is_last { weekday - 1.0 } else { weekday + 1.0 }) % 5.0 + 1.0
            }
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}

/// `ENYearMonthDayParser`, which takes the month and the day in either order.
pub fn year_month_day() -> Parser {
    const YEAR_NUMBER_GROUP: usize = 1;
    const MONTH_NAME_GROUP: usize = 2;
    const MONTH_NUMBER_GROUP: usize = 3;
    const DATE_NUMBER_GROUP: usize = 4;
    let pattern = format!(
        r"([0-9]{{4}})[-\.\/\s](?:({})|([0-9]{{1,2}}))[-\.\/\s]([0-9]{{1,2}})(?=\W|$)",
        match_any_pattern(MONTH_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let year = parse_int(found.group(YEAR_NUMBER_GROUP));
        let mut day = parse_int(found.group(DATE_NUMBER_GROUP));
        let mut month = found
            .truthy(MONTH_NUMBER_GROUP)
            .map_or_else(|| month_of(MONTH_DICTIONARY, found.group(MONTH_NAME_GROUP)), parse_int);
        if !(1.0..=12.0).contains(&month) && (1.0..=12.0).contains(&day) {
            (month, day) = (day, month);
        }
        if !(1.0..=31.0).contains(&day) {
            return None;
        }
        let components = context
            .components()
            .with(Component::Day, day)
            .with(Component::Month, month)
            .with(Component::Year, year);
        Some(context.result_of(found, components))
    })
}

/// `ENYearMonthNameParser`
pub fn year_month_name() -> Parser {
    const YEAR_PATTERN: &str = r"(?:[1-9][0-9]{0,3}\s{0,2}(?:BE|AD|BC|BCE|CE)|[1-9][0-9]{3})";
    const YEAR_GROUP: usize = 1;
    const MONTH_NAME_GROUP: usize = 2;
    let pattern = format!(
        r"({YEAR_PATTERN})(?:\s*[-.\/,]?\s*|\s+of\s+)({})(?=[^\s\w]|\s+[^0-9]|\s+$|$)",
        match_any_pattern(MONTH_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let year = parse_year(found.group(YEAR_GROUP));
        let month = month_of(MONTH_DICTIONARY, found.group(MONTH_NAME_GROUP));
        Some(context.result_of(found, month_components(context, Some(year), month)))
    })
}
