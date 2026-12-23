//! chrono-node `common/casualReferences.js`: the dates and the times that a word stands for.

use super::super::calculation::{assign_similar_date, assign_similar_time, imply_similar_time};
use super::super::results::{AM, Component, PM, ParsingComponents, Reference};

/// The milliseconds of a day.
const DAY: f64 = 24.0 * 60.0 * 60.0 * 1000.0;

/// `imply()` of the start of an hour.
fn imply_hour(component: &mut ParsingComponents, hour: f64) {
    component.imply(Component::Hour, hour);
    imply_whole_hour(component);
}

fn imply_whole_hour(component: &mut ParsingComponents) {
    component.imply(Component::Minute, 0.0);
    component.imply(Component::Second, 0.0);
    component.imply(Component::Millisecond, 0.0);
}

pub fn now(reference: &Reference) -> ParsingComponents {
    let target = reference.date();
    let mut component = ParsingComponents::new(reference);
    assign_similar_date(&mut component, &target);
    assign_similar_time(&mut component, &target);
    component.assign(Component::TimezoneOffset, target.utc_offset());
    component.into_casual_reference()
}

pub fn today(reference: &Reference) -> ParsingComponents {
    the_day_after(reference, 0.0).into_casual_reference()
}

pub fn yesterday(reference: &Reference) -> ParsingComponents {
    the_day_after(reference, -1.0).into_casual_reference()
}

pub fn tomorrow(reference: &Reference) -> ParsingComponents {
    the_day_after(reference, 1.0).into_casual_reference()
}

/// `theDayAfter()`, and `theDayBefore()` with a negative number.
pub fn the_day_after(reference: &Reference, days: f64) -> ParsingComponents {
    let mut target = reference.date();
    let mut component = ParsingComponents::new(reference);
    target.add_days(days);
    assign_similar_date(&mut component, &target);
    imply_similar_time(&mut component, &target);
    component.delete(Component::Meridiem);
    component
}

pub fn tonight(reference: &Reference, hour: f64) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    assign_similar_date(&mut component, &reference.date());
    component.imply(Component::Hour, hour);
    component.imply(Component::Meridiem, PM);
    component.into_casual_reference()
}

pub fn last_night(reference: &Reference, hour: f64) -> ParsingComponents {
    let mut target = reference.date();
    let mut component = ParsingComponents::new(reference);
    if target.hours() < 6.0 {
        target = target.plus(-DAY);
    }
    assign_similar_date(&mut component, &target);
    component.imply(Component::Hour, hour);
    component
}

pub fn evening(reference: &Reference, hour: f64) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    component.imply(Component::Meridiem, PM);
    component.imply(Component::Hour, hour);
    component.into_casual_reference()
}

pub fn yesterday_evening(reference: &Reference, hour: f64) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    assign_similar_date(&mut component, &reference.date().plus(-DAY));
    component.imply(Component::Hour, hour);
    component.imply(Component::Meridiem, PM);
    component.into_casual_reference()
}

pub fn midnight(reference: &Reference) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    if reference.date().hours() > 2.0 {
        component.add_days_as_implied(1.0);
    }
    component.assign(Component::Hour, 0.0);
    imply_whole_hour(&mut component);
    component.into_casual_reference()
}

pub fn morning(reference: &Reference, hour: f64) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    component.imply(Component::Meridiem, AM);
    imply_hour(&mut component, hour);
    component.into_casual_reference()
}

pub fn afternoon(reference: &Reference, hour: f64) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    component.imply(Component::Meridiem, PM);
    imply_hour(&mut component, hour);
    component.into_casual_reference()
}

pub fn noon(reference: &Reference) -> ParsingComponents {
    let mut component = ParsingComponents::new(reference);
    component.imply(Component::Meridiem, AM);
    component.assign(Component::Hour, 12.0);
    imply_whole_hour(&mut component);
    component.into_casual_reference()
}
