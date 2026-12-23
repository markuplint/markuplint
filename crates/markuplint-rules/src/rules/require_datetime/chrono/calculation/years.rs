//! chrono-node `calculation/years.js`.

use super::super::date::JsDate;
use super::duration::{Duration, Unit, add_duration};

/// `findMostLikelyADYear()`: a year of one or two digits is one of 1951 to 2050.
pub fn find_most_likely_ad_year(year: f64) -> f64 {
    if year < 100.0 {
        if year > 50.0 { year + 1900.0 } else { year + 2000.0 }
    } else {
        year
    }
}

/// `findYearClosestToRef()`: the year that brings a day of a month nearest to the reference.
pub fn find_year_closest_to_ref(reference: &JsDate, day: f64, month: f64) -> f64 {
    let mut date = reference.clone();
    date.set_month(month - 1.0);
    date.set_date(day);
    let next_year = add_duration(&date, &mut Duration::of(Unit::Year, 1.0));
    let last_year = add_duration(&date, &mut Duration::of(Unit::Year, -1.0));
    let distance = |date: &JsDate| (date.time() - reference.time()).abs();
    if distance(&next_year) < distance(&date) {
        next_year.full_year()
    } else if distance(&last_year) < distance(&date) {
        last_year.full_year()
    } else {
        date.full_year()
    }
}
