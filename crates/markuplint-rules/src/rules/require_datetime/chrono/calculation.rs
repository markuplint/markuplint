//! chrono-node `calculation/` and `utils/dates.js`.

pub mod duration;
pub mod merging;
pub mod weekdays;
pub mod years;

use super::date::JsDate;
use super::results::{AM, Component, PM, ParsingComponents};

pub fn assign_similar_date(component: &mut ParsingComponents, target: &JsDate) {
    component.assign(Component::Day, target.date());
    component.assign(Component::Month, target.month() + 1.0);
    component.assign(Component::Year, target.full_year());
}

pub fn assign_similar_time(component: &mut ParsingComponents, target: &JsDate) {
    component.assign(Component::Hour, target.hours());
    component.assign(Component::Minute, target.minutes());
    component.assign(Component::Second, target.seconds());
    component.assign(Component::Millisecond, target.milliseconds());
    component.assign(Component::Meridiem, meridiem_of(target));
}

pub fn imply_similar_date(component: &mut ParsingComponents, target: &JsDate) {
    component.imply(Component::Day, target.date());
    component.imply(Component::Month, target.month() + 1.0);
    component.imply(Component::Year, target.full_year());
}

pub fn imply_similar_time(component: &mut ParsingComponents, target: &JsDate) {
    component.imply(Component::Hour, target.hours());
    component.imply(Component::Minute, target.minutes());
    component.imply(Component::Second, target.seconds());
    component.imply(Component::Millisecond, target.milliseconds());
    component.imply(Component::Meridiem, meridiem_of(target));
}

fn meridiem_of(target: &JsDate) -> f64 {
    if target.hours() < 12.0 { AM } else { PM }
}
