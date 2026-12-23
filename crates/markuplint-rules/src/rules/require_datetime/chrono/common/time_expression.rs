//! chrono-node `common/parsers/AbstractTimeExpressionParser.js`: a time in digits, or a range of times.

use markuplint_types::check::js_regex::JsRegex;

use super::super::pattern::{Match, js, parse_int, regex};
use super::super::results::{AM, Component, PM, ParsingComponents, ParsingResult};
use super::super::{Context, Parser};
use super::specific_time::{after_noon, before_noon};

/// The group before the time in the first pattern, the word between the two times in the second one.
const LEADING_GROUP: usize = 1;
const HOUR_GROUP: usize = 2;
const MINUTE_GROUP: usize = 3;
const SECOND_GROUP: usize = 4;
const MILLI_SECOND_GROUP: usize = 5;
pub const AM_PM_HOUR_GROUP: usize = 6;

type ExtractPrimary = fn(&Context<'_>, &Match) -> Option<ParsingComponents>;
type ExtractFollowing = fn(&Context<'_>, &Match, &mut ParsingResult) -> Option<ParsingComponents>;

/// What a language gives to `AbstractTimeExpressionParser`: the methods that it overrides.
pub struct TimeExpression {
    /// `primaryPatternLeftBoundary()`
    pub left_boundary: &'static str,
    /// `primaryPrefix()`
    pub primary_prefix: &'static str,
    /// `primarySuffix()`
    pub primary_suffix: &'static str,
    /// `followingPhase()`
    pub following_phase: &'static str,
    /// `followingSuffix()`
    pub following_suffix: &'static str,
    /// `patternFlags()`
    pub flags: &'static str,
    /// `extractPrimaryTimeComponents()`
    pub extract_primary: ExtractPrimary,
    /// `extractFollowingTimeComponents()`
    pub extract_following: ExtractFollowing,
}

impl TimeExpression {
    /// The methods as the abstract class has them.
    pub const BASE: Self = Self {
        left_boundary: r"(^|\s|T|\b)",
        primary_prefix: "",
        primary_suffix: r"(?!/)(?=\W|$)",
        following_phase: "",
        following_suffix: r"(?!/)(?=\W|$)",
        flags: "i",
        extract_primary: extract_primary_time_components,
        extract_following: extract_following_time_components,
    };

    /// `primaryTimePattern()`
    fn primary_pattern(&self) -> JsRegex {
        let Self {
            left_boundary,
            primary_prefix,
            primary_suffix,
            ..
        } = self;
        let pattern = format!(
            r"{left_boundary}{primary_prefix}(\d{{1,4}})(?:(?:\.|:|：)(\d{{1,2}})(?:(?::|：)(\d{{2}})(?:\.(\d{{1,6}}))?)?)?(?:\s*(a\.m\.|p\.m\.|am?|pm?))?{primary_suffix}"
        );
        regex(&pattern, self.flags)
    }

    /// `followingTimePatten()`
    fn following_pattern(&self) -> JsRegex {
        let Self {
            following_phase,
            following_suffix,
            ..
        } = self;
        let pattern = format!(
            r"^({following_phase})(\d{{1,4}})(?:(?:\.|\:|\：)(\d{{1,2}})(?:(?:\.|\:|\：)(\d{{1,2}})(?:\.(\d{{1,6}}))?)?)?(?:\s*(a\.m\.|p\.m\.|am?|pm?))?{following_suffix}"
        );
        regex(&pattern, "i")
    }

    pub fn parser(self) -> Parser {
        let following_pattern = self.following_pattern();
        Parser::new(self.primary_pattern(), move |context, found| {
            self.extract(&following_pattern, context, found)
        })
    }

    /// `extract()`
    fn extract(&self, following_pattern: &JsRegex, context: &Context<'_>, found: &mut Match) -> Option<ParsingResult> {
        let Some(start) = (self.extract_primary)(context, found) else {
            // A year goes on being read after its four digits
            found.index = if js!(r"^\d{4}").is_match(found.text()) {
                found.index + 4
            } else {
                found.end()
            };
            return None;
        };
        let text = &found.text()[found.group(LEADING_GROUP).len()..];
        let mut result = context.result(found.end_of(LEADING_GROUP), text, start);
        found.index = found.end();
        let following = Match::find(following_pattern, context.text_from(found.index), found.index);
        let Some(following) = following else {
            return is_likely_without_following(&result.text).then_some(result);
        };
        let starts_with_long_number = js!(r"^\d{3,4}").is_match(&result.text);
        if starts_with_long_number
            && (js!(r"^\s*([+-])\s*\d{2,4}$").is_match(following.text())
                || js!(r"^\s*([+-])\s*\d{2}\W\d{2}").is_match(following.text()))
        {
            return None;
        }
        if js!(r"^\s*([+-])\s*\d{3,4}$").is_match(following.text()) {
            return is_likely_without_following(&result.text).then_some(result);
        }
        result.end = (self.extract_following)(context, &following, &mut result);
        if result.end.is_some() {
            result.text.push_str(following.text());
        }
        is_likely_with_following(&result.text).then_some(result)
    }
}

/// The hour of the day and the meridiem of an hour with `a.m.` or `p.m.`; `None` when they do not go together.
fn read_am_pm(am_pm: &str, hour: f64) -> Option<(f64, f64)> {
    (hour <= 12.0).then(|| {
        if am_pm.starts_with(['a', 'A']) {
            before_noon(hour)
        } else {
            after_noon(hour)
        }
    })
}

/// What `ENTimeExpressionParser` and `RUTimeExpressionParser` do with the words for the night (or the evening), the
/// afternoon and the morning after a time.
pub fn read_part_of_day(components: &mut ParsingComponents, text: &str, words: [&str; 3]) {
    let [night, afternoon, morning] = words;
    let hour = components.number(Component::Hour);
    if text.ends_with(night) {
        if (6.0..12.0).contains(&hour) {
            components.assign(Component::Hour, hour + 12.0);
            components.assign(Component::Meridiem, PM);
        } else if hour < 6.0 {
            components.assign(Component::Meridiem, AM);
        }
    }
    if text.ends_with(afternoon) {
        components.assign(Component::Meridiem, PM);
        if (0.0..=6.0).contains(&hour) {
            components.assign(Component::Hour, hour + 12.0);
        }
    }
    if text.ends_with(morning) {
        components.assign(Component::Meridiem, AM);
    }
}

/// `extractPrimaryTimeComponents()` of the languages that take four digits alone for a year.
pub fn extract_primary_unless_year(context: &Context<'_>, found: &Match) -> Option<ParsingComponents> {
    if js!(r"^\s*\d{4}\s*$").is_match(found.text()) {
        return None;
    }
    extract_primary_time_components(context, found)
}

/// Reads the milliseconds and the seconds of a match into `components`; `None` when they are not in a minute.
fn assign_seconds(components: &mut ParsingComponents, found: &Match) -> Option<()> {
    if let Some(fraction) = found.get(MILLI_SECOND_GROUP) {
        components.assign(Component::Millisecond, parse_int(&fraction[..fraction.len().min(3)]));
    }
    if let Some(second) = found.get(SECOND_GROUP) {
        let second = parse_int(second);
        if second >= 60.0 {
            return None;
        }
        components.assign(Component::Second, second);
    }
    Some(())
}

/// `extractPrimaryTimeComponents()` of the abstract class
pub fn extract_primary_time_components(context: &Context<'_>, found: &Match) -> Option<ParsingComponents> {
    let mut components = context.components();
    let mut hour = parse_int(found.group(HOUR_GROUP));
    let mut minute = 0.0;
    let am_pm = found.get(AM_PM_HOUR_GROUP);
    if hour > 100.0 {
        if found.group(HOUR_GROUP).len() == 4 && found.get(MINUTE_GROUP).is_none() && am_pm.is_none() {
            return None;
        }
        if found.get(MINUTE_GROUP).is_some() {
            return None;
        }
        minute = hour % 100.0;
        hour = (hour / 100.0).floor();
    }
    if hour > 24.0 {
        return None;
    }
    if let Some(text) = found.get(MINUTE_GROUP) {
        if text.len() == 1 && am_pm.is_none() {
            return None;
        }
        minute = parse_int(text);
    }
    if minute >= 60.0 {
        return None;
    }
    let mut meridiem = (hour > 12.0).then_some(PM);
    if let Some(am_pm) = am_pm {
        let (read_hour, read_meridiem) = read_am_pm(am_pm, hour)?;
        hour = read_hour;
        meridiem = Some(read_meridiem);
    }
    components.assign(Component::Hour, hour);
    components.assign(Component::Minute, minute);
    if let Some(meridiem) = meridiem {
        components.assign(Component::Meridiem, meridiem);
    } else {
        components.imply(Component::Meridiem, if hour < 12.0 { AM } else { PM });
    }
    assign_seconds(&mut components, found)?;
    Some(components)
}

/// `extractFollowingTimeComponents()` of the abstract class. The end of the range may tell the meridiem of its start.
pub fn extract_following_time_components(
    context: &Context<'_>,
    found: &Match,
    result: &mut ParsingResult,
) -> Option<ParsingComponents> {
    let mut components = context.components();
    assign_seconds(&mut components, found)?;
    let mut hour = parse_int(found.group(HOUR_GROUP));
    let mut minute = 0.0;
    if let Some(text) = found.get(MINUTE_GROUP) {
        minute = parse_int(text);
    } else if hour > 100.0 {
        minute = hour % 100.0;
        hour = (hour / 100.0).floor();
    }
    if minute >= 60.0 || hour > 24.0 {
        return None;
    }
    let mut meridiem = (hour >= 12.0).then_some(PM);
    if let Some(am_pm) = found.get(AM_PM_HOUR_GROUP) {
        let (read_hour, read_meridiem) = read_am_pm(am_pm, hour)?;
        if read_meridiem == AM && hour == 12.0 && !components.is_certain(Component::Day) {
            components.add_days_as_implied(1.0);
        }
        hour = read_hour;
        meridiem = Some(read_meridiem);
        let start = &mut result.start;
        if !start.is_certain(Component::Meridiem) {
            let start_hour = start.number(Component::Hour);
            start.imply(Component::Meridiem, read_meridiem);
            if read_meridiem == AM {
                if start_hour == 12.0 {
                    start.assign(Component::Hour, 0.0);
                }
            } else if start_hour != 12.0 {
                start.assign(Component::Hour, start_hour + 12.0);
            }
        }
    }
    components.assign(Component::Hour, hour);
    components.assign(Component::Minute, minute);
    let start_hour = result.start.number(Component::Hour);
    if let Some(meridiem) = meridiem {
        components.assign(Component::Meridiem, meridiem);
    } else if result.start.is_certain(Component::Meridiem) && start_hour > 12.0 {
        if start_hour - 12.0 > hour {
            components.imply(Component::Meridiem, AM);
        } else {
            components.assign(Component::Hour, hour + 12.0);
            components.assign(Component::Meridiem, PM);
        }
    } else {
        components.imply(Component::Meridiem, AM);
    }
    if components.date().time() < result.start.date().time() {
        components.add_days_as_implied(1.0);
    }
    Some(components)
}

/// Whether a number with points in it is one of a time (`10.30`).
fn is_time_with_points(number: &str) -> bool {
    !number.contains('.') || js!(r"\d(\.\d{2})+$").is_match(number)
}

/// `checkAndReturnWithoutFollowingPattern()`: whether the text of a time is not only a number.
fn is_likely_without_following(text: &str) -> bool {
    if js!(r"^\d$").is_match(text) || js!(r"^\d\d\d+$").is_match(text) || js!(r"\d[apAP]$").is_match(text) {
        return false;
    }
    js!(r"[^\d:.](\d[\d.]+)$").captures(text).is_none_or(|ending| {
        let number = ending.numbered[1].as_deref().unwrap_or_default();
        is_time_with_points(number) && parse_int(number) <= 24.0
    })
}

/// `checkAndReturnWithFollowingPattern()`: whether the text of a range of times is not only two numbers.
fn is_likely_with_following(text: &str) -> bool {
    if js!(r"^\d+-\d+$").is_match(text) {
        return false;
    }
    js!(r"[^\d:.](\d[\d.]+)\s*-\s*(\d[\d.]+)$")
        .captures(text)
        .is_none_or(|ending| {
            let number = |group: usize| ending.numbered[group].as_deref().unwrap_or_default();
            is_time_with_points(number(2)) && parse_int(number(2)) <= 24.0 && parse_int(number(1)) <= 24.0
        })
}
