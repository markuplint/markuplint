//! chrono-node `calculation/weekdays.js`.

use super::super::date::JsDate;
use super::super::results::{Component, ParsingComponents, Reference};

pub const SUNDAY: f64 = 0.0;
pub const MONDAY: f64 = 1.0;
pub const FRIDAY: f64 = 5.0;
pub const SATURDAY: f64 = 6.0;

/// The word before a weekday
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Modifier {
    This,
    Last,
    Next,
}

/// `createParsingComponentsAtWeekday()`
pub fn components_at_weekday(reference: &Reference, weekday: f64, modifier: Option<Modifier>) -> ParsingComponents {
    let mut components = ParsingComponents::new(reference);
    components.add_days_as_implied(days_to_weekday(&reference.date(), weekday, modifier));
    components.assign(Component::Weekday, weekday);
    components
}

/// `getDaysToWeekday()`
fn days_to_weekday(reference: &JsDate, weekday: f64, modifier: Option<Modifier>) -> f64 {
    let reference_weekday = reference.day();
    let forward = days_forward_to_weekday(reference, weekday);
    match modifier {
        Some(Modifier::This) => forward,
        Some(Modifier::Last) => backward_days_to_weekday(reference, weekday),
        Some(Modifier::Next) => {
            if reference_weekday == SUNDAY {
                if weekday == SUNDAY { 7.0 } else { weekday }
            } else if reference_weekday == SATURDAY {
                if weekday == SATURDAY {
                    7.0
                } else if weekday == SUNDAY {
                    8.0
                } else {
                    1.0 + weekday
                }
            } else if weekday < reference_weekday && weekday != SUNDAY {
                forward
            } else {
                forward + 7.0
            }
        }
        // `getDaysToWeekdayClosest()`
        None => {
            let backward = backward_days_to_weekday(reference, weekday);
            if forward < -backward { forward } else { backward }
        }
    }
}

/// `getDaysForwardToWeekday()`
fn days_forward_to_weekday(reference: &JsDate, weekday: f64) -> f64 {
    let count = weekday - reference.day();
    if count < 0.0 { count + 7.0 } else { count }
}

/// `getBackwardDaysToWeekday()`
fn backward_days_to_weekday(reference: &JsDate, weekday: f64) -> f64 {
    let count = weekday - reference.day();
    if count >= 0.0 { count - 7.0 } else { count }
}
